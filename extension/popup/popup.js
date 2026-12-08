const enabledInput = document.querySelector("#enabled");
const status = document.querySelector("#status");

chrome.storage.local.get({ enabled: true }, ({ enabled }) => {
  enabledInput.checked = enabled;
  updateStatus(enabled);
});

enabledInput.addEventListener("change", () => {
  const enabled = enabledInput.checked;
  chrome.storage.local.set({ enabled }, () => updateStatus(enabled));
});

function updateStatus(enabled) {
  status.textContent = enabled ? "Enabled" : "Disabled";
  status.dataset.enabled = String(enabled);
}

