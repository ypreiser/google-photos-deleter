// Popup script for Google Photos Deleter

document.addEventListener('DOMContentLoaded', async () => {
  const elements = {
    notOnPhotos: document.getElementById('not-on-photos'),
    mainContent: document.getElementById('main-content'),
    cutoffDate: document.getElementById('cutoff-date'),
    delay: document.getElementById('delay'),
    autoScroll: document.getElementById('auto-scroll'),
    batchSize: document.getElementById('batch-size'),
    btnStart: document.getElementById('btn-start'),
    btnStop: document.getElementById('btn-stop'),
    btnSelectOnly: document.getElementById('btn-select-only'),
    status: document.getElementById('status'),
    statusText: document.querySelector('.status-text'),
    progressFill: document.querySelector('.progress-fill'),
    selectedCount: document.getElementById('selected-count'),
    deletedCount: document.getElementById('deleted-count'),
    skippedCount: document.getElementById('skipped-count')
  };

  // Check if we're on Google Photos
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const isOnPhotos = tab?.url?.includes('photos.google.com');

  if (!isOnPhotos) {
    elements.notOnPhotos.classList.remove('hidden');
    elements.mainContent.classList.add('hidden');
    return;
  }

  // Load saved settings
  const savedSettings = await chrome.storage.local.get([
    'cutoffDate', 'delay', 'autoScroll', 'batchSize'
  ]);

  if (savedSettings.cutoffDate) elements.cutoffDate.value = savedSettings.cutoffDate;
  if (savedSettings.delay) elements.delay.value = savedSettings.delay;
  if (savedSettings.autoScroll !== undefined) elements.autoScroll.checked = savedSettings.autoScroll;
  if (savedSettings.batchSize) elements.batchSize.value = savedSettings.batchSize;

  // Save settings on change
  const saveSettings = () => {
    chrome.storage.local.set({
      cutoffDate: elements.cutoffDate.value,
      delay: parseInt(elements.delay.value),
      autoScroll: elements.autoScroll.checked,
      batchSize: parseInt(elements.batchSize.value)
    });
  };

  elements.cutoffDate.addEventListener('change', saveSettings);
  elements.delay.addEventListener('change', saveSettings);
  elements.autoScroll.addEventListener('change', saveSettings);
  elements.batchSize.addEventListener('change', saveSettings);

  // Update status display
  const updateStatus = (text, progress = null) => {
    elements.status.classList.remove('hidden');
    elements.statusText.textContent = text;
    if (progress !== null) {
      elements.progressFill.style.width = `${progress}%`;
    }
  };

  const updateStats = (selected, deleted, skipped) => {
    elements.selectedCount.textContent = selected;
    elements.deletedCount.textContent = deleted;
    elements.skippedCount.textContent = skipped;
  };

  // Send message to content script
  const sendMessage = (action, data = {}) => {
    return chrome.tabs.sendMessage(tab.id, { action, ...data });
  };

  // Listen for updates from content script
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'status') {
      updateStatus(message.text, message.progress);
    } else if (message.type === 'stats') {
      updateStats(message.selected, message.deleted, message.skipped);
    } else if (message.type === 'complete') {
      elements.btnStart.classList.remove('hidden');
      elements.btnSelectOnly.classList.remove('hidden');
      elements.btnStop.classList.add('hidden');
      updateStatus(message.text, 100);
    } else if (message.type === 'error') {
      updateStatus(`Error: ${message.text}`, null);
      elements.btnStart.classList.remove('hidden');
      elements.btnSelectOnly.classList.remove('hidden');
      elements.btnStop.classList.add('hidden');
    }
  });

  // Start deletion process
  elements.btnStart.addEventListener('click', async () => {
    elements.btnStart.classList.add('hidden');
    elements.btnSelectOnly.classList.add('hidden');
    elements.btnStop.classList.remove('hidden');
    updateStatus('Starting...', 0);
    updateStats(0, 0, 0);

    try {
      await sendMessage('start', {
        cutoffDate: elements.cutoffDate.value,
        delay: parseInt(elements.delay.value),
        autoScroll: elements.autoScroll.checked,
        batchSize: parseInt(elements.batchSize.value),
        deleteAfterSelect: true
      });
    } catch (error) {
      updateStatus(`Error: ${error.message}`, null);
      elements.btnStart.classList.remove('hidden');
      elements.btnSelectOnly.classList.remove('hidden');
      elements.btnStop.classList.add('hidden');
    }
  });

  // Select only (no delete)
  elements.btnSelectOnly.addEventListener('click', async () => {
    elements.btnStart.classList.add('hidden');
    elements.btnSelectOnly.classList.add('hidden');
    elements.btnStop.classList.remove('hidden');
    updateStatus('Starting selection...', 0);
    updateStats(0, 0, 0);

    try {
      await sendMessage('start', {
        cutoffDate: elements.cutoffDate.value,
        delay: parseInt(elements.delay.value),
        autoScroll: elements.autoScroll.checked,
        batchSize: parseInt(elements.batchSize.value),
        deleteAfterSelect: false
      });
    } catch (error) {
      updateStatus(`Error: ${error.message}`, null);
      elements.btnStart.classList.remove('hidden');
      elements.btnSelectOnly.classList.remove('hidden');
      elements.btnStop.classList.add('hidden');
    }
  });

  // Stop process
  elements.btnStop.addEventListener('click', async () => {
    try {
      await sendMessage('stop');
      elements.btnStart.classList.remove('hidden');
      elements.btnSelectOnly.classList.remove('hidden');
      elements.btnStop.classList.add('hidden');
      updateStatus('Stopped by user', null);
    } catch (error) {
      console.error('Error stopping:', error);
    }
  });
});
