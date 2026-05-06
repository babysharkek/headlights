import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import fs from "node:fs";
import path from "node:path";

const DATA_FILE = path.join(process.cwd(), "data", "auth.json");

function loadData() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return { codes: {}, challenges: {} };
  }
}

function saveData(data) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function getCredentials(codeData) {
  if (!codeData) return [];
  if (Array.isArray(codeData.credentials)) return codeData.credentials;
  if (codeData.credential) return [codeData.credential];
  return [];
}

export function isValidCode(code) {
  const data = loadData();
  return code in data.codes;
}

export function isCodeClaimed(code) {
  const data = loadData();
  const codeData = data.codes[code];
  return codeData?.claimed === true || getCredentials(codeData).length > 0;
}

export function addCode(code) {
  const data = loadData();
  const key = code;
  if (!(key in data.codes)) {
    data.codes[key] = { claimed: false, credentials: [], userId: null };
    saveData(data);
  }
}

export async function getRegistrationOptions(code, rpID) {
  const data = loadData();
  const key = code;
  const codeData = data.codes[key];
  const userId = codeData?.userId || crypto.randomUUID();

  const existingCredentials = getCredentials(codeData);

  const options = await generateRegistrationOptions({
    rpName: "Star Proxy",
    rpID,
    userName: key,
    userID: new TextEncoder().encode(userId),
    timeout: 120000,
    attestationType: "none",
    excludeCredentials: existingCredentials.map(c => ({ id: c.id })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "preferred",
    },
  });

  if (!data.challenges) data.challenges = {};
  data.challenges[key] = {
    challenge: options.challenge,
    type: "registration",
    userId,
  };
  saveData(data);

  return options;
}

export async function verifyRegistration(code, body, rpID, origin) {
  const data = loadData();
  const key = code;
  const challengeData = data.challenges?.[key];

  if (!challengeData || challengeData.type !== "registration") {
    throw new Error("No registration challenge found");
  }

  const verification = await verifyRegistrationResponse({
    response: body,
    expectedChallenge: challengeData.challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
  });

  if (verification.verified && verification.registrationInfo) {
    const { credential } = verification.registrationInfo;
    const newCred = {
      id: credential.id,
      publicKey: Buffer.from(credential.publicKey).toString("base64"),
      counter: credential.counter,
      transports: body.response?.transports ?? [],
    };

    if (!Array.isArray(data.codes[key].credentials)) {
      const old = data.codes[key].credential;
      data.codes[key].credentials = old ? [old] : [];
      delete data.codes[key].credential;
    }

    const isDuplicate = data.codes[key].credentials.some(c => c.id === newCred.id);
    if (!isDuplicate) {
      data.codes[key].credentials.push(newCred);
    }

    data.codes[key].claimed = true;
    data.codes[key].userId = challengeData.userId;
    delete data.challenges[key];
    saveData(data);
    return true;
  }
  return false;
}

export async function getAuthenticationOptions(code, rpID) {
  const data = loadData();
  const key = code;
  const codeData = data.codes[key];
  const credentials = getCredentials(codeData);

  if (!codeData?.claimed || credentials.length === 0) {
    throw new Error("No credential found for this code");
  }

  const options = await generateAuthenticationOptions({
    rpID,
    allowCredentials: credentials.map(c => ({
      id: c.id,
      transports: c.transports ?? [],
    })),
    userVerification: "preferred",
    timeout: 120000,
  });

  if (!data.challenges) data.challenges = {};
  data.challenges[key] = { challenge: options.challenge, type: "authentication" };
  saveData(data);

  return options;
}

export async function verifyAuthentication(code, body, rpID, origin) {
  const data = loadData();
  const key = code;
  const codeData = data.codes[key];
  const challengeData = data.challenges?.[key];
  const credentials = getCredentials(codeData);

  if (credentials.length === 0 || !challengeData) {
    throw new Error("Invalid authentication state");
  }

  const matchingCred = credentials.find(c => c.id === body.id);
  if (!matchingCred) {
    throw new Error("Passkey not recognized for this code.");
  }

  const verification = await verifyAuthenticationResponse({
    response: body,
    expectedChallenge: challengeData.challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    credential: {
      id: matchingCred.id,
      publicKey: Buffer.from(matchingCred.publicKey, "base64"),
      counter: matchingCred.counter,
      transports: matchingCred.transports ?? [],
    },
  });

  if (verification.verified) {
    matchingCred.counter = verification.authenticationInfo.newCounter;

    if (!Array.isArray(data.codes[key].credentials)) {
      data.codes[key].credentials = credentials;
      delete data.codes[key].credential;
    }

    delete data.challenges[key];
    saveData(data);
    return true;
  }
  return false;
}

export function requireAuth(req, res, next) {
  const openPrefixes = ["/auth/", "/assets/media/favicon/"];
  const openExact = ["/login", "/favicon.png"];

  if (
    openExact.includes(req.path) ||
    openPrefixes.some(p => req.path.startsWith(p))
  ) {
    return next();
  }

  if (req.session?.authenticated) return next();

  if (req.headers["content-type"]?.includes("application/json")) {
    return res.status(401).json({ error: "Not authenticated." });
  }

  res.redirect("/login");
}
