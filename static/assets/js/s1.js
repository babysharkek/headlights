// settings.js — panic key only
let eventKey   = JSON.parse(localStorage.getItem("eventKey"))  || ["`"];
let eventKeyRaw = localStorage.getItem("eventKeyRaw") || "`";
let pLink      = localStorage.getItem("pLink")        || "https://classroom.google.com/";

document.addEventListener("DOMContentLoaded", () => {
  const ki = document.getElementById("eventKeyInput");
  const li = document.getElementById("linkInput");
  if (ki) ki.value = eventKeyRaw;
  if (li) li.value = pLink;
});

const eventKeyInput = document.getElementById("eventKeyInput");
if (eventKeyInput) {
  eventKeyInput.addEventListener("input", () => {
    eventKey = eventKeyInput.value.split(",");
  });
}

const linkInput = document.getElementById("linkInput");
if (linkInput) {
  linkInput.addEventListener("input", () => {
    pLink = linkInput.value;
  });
}

function saveEventKey() {
  const ki = document.getElementById("eventKeyInput");
  const li = document.getElementById("linkInput");
  if (!ki) return;
  eventKeyRaw = ki.value;
  eventKey    = ki.value.split(",");
  pLink       = li ? li.value : pLink;
  localStorage.setItem("eventKey",    JSON.stringify(eventKey));
  localStorage.setItem("eventKeyRaw", eventKeyRaw);
  localStorage.setItem("pLink",       pLink);
  window.location = window.location;
}
