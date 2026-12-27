document.addEventListener('DOMContentLoaded', async () => {
  const data = await chrome.storage.local.get(['updateAvailable', 'latestVersion', 'downloadUrl']);

  if (data.updateAvailable) {
    document.getElementById('update-banner').style.display = 'block';
    document.getElementById('new-version').textContent = 'v' + data.latestVersion;
    document.getElementById('update-btn').href = data.downloadUrl;
  }
});
