// Content script for Google Photos Deleter
// This script runs on photos.google.com and handles photo selection/deletion

(function() {
  'use strict';

  let isRunning = false;
  let shouldStop = false;
  let stats = { selected: 0, deleted: 0, skipped: 0 };

  // Send status update to popup
  const sendStatus = (text, progress = null) => {
    chrome.runtime.sendMessage({ type: 'status', text, progress });
  };

  const sendStats = () => {
    chrome.runtime.sendMessage({
      type: 'stats',
      selected: stats.selected,
      deleted: stats.deleted,
      skipped: stats.skipped
    });
  };

  const sendComplete = (text) => {
    chrome.runtime.sendMessage({ type: 'complete', text });
  };

  const sendError = (text) => {
    chrome.runtime.sendMessage({ type: 'error', text });
  };

  // Wait for specified milliseconds
  const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  // Wait for element to appear
  const waitForElement = async (selector, timeout = 10000) => {
    const startTime = Date.now();
    while (Date.now() - startTime < timeout) {
      const element = document.querySelector(selector);
      if (element) return element;
      await wait(100);
    }
    return null;
  };

  // Parse date from photo element
  // Google Photos shows dates in various formats depending on locale
  const parseDateFromPhoto = (photoElement) => {
    // Try to get the aria-label which often contains the date
    const ariaLabel = photoElement.getAttribute('aria-label');
    if (ariaLabel) {
      // Try to extract date from aria-label
      // Format examples: "Photo - Jun 15, 2021", "Video - December 25, 2021"
      const datePatterns = [
        /(\w+ \d{1,2}, \d{4})/,  // Jun 15, 2021
        /(\d{1,2} \w+ \d{4})/,    // 15 Jun 2021
        /(\d{4}-\d{2}-\d{2})/,    // 2021-06-15
        /(\d{1,2}\/\d{1,2}\/\d{4})/, // 6/15/2021
      ];

      for (const pattern of datePatterns) {
        const match = ariaLabel.match(pattern);
        if (match) {
          const date = new Date(match[1]);
          if (!isNaN(date.getTime())) {
            return date;
          }
        }
      }
    }

    // Try data attributes
    const dataTimestamp = photoElement.getAttribute('data-timestamp');
    if (dataTimestamp) {
      return new Date(parseInt(dataTimestamp));
    }

    return null;
  };

  // Get all visible photo elements
  const getPhotoElements = () => {
    // Google Photos uses various selectors for photo containers
    // These may need updates if Google changes their UI
    const selectors = [
      '[data-latest-bg]',  // Photo thumbnails
      '[aria-label*="Photo"]',
      '[aria-label*="Video"]',
      'div[data-id]',
      'c-wiz[data-p]'
    ];

    let photos = [];
    for (const selector of selectors) {
      const elements = document.querySelectorAll(selector);
      if (elements.length > 0) {
        photos = Array.from(elements);
        break;
      }
    }

    return photos;
  };

  // Check if photo is after cutoff date
  const isPhotoAfterCutoff = (photoElement, cutoffDate) => {
    const photoDate = parseDateFromPhoto(photoElement);
    if (!photoDate) {
      // If we can't determine the date, we'll need to open the photo
      return null; // Unknown
    }
    return photoDate > cutoffDate;
  };

  // Simulate click on element
  const clickElement = async (element, delay = 100) => {
    if (!element) return false;

    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    await wait(delay / 2);

    // Try multiple click methods
    try {
      element.click();
    } catch (e) {
      // If direct click fails, try dispatching events
      const events = ['mousedown', 'mouseup', 'click'];
      for (const eventType of events) {
        element.dispatchEvent(new MouseEvent(eventType, {
          bubbles: true,
          cancelable: true,
          view: window
        }));
      }
    }

    await wait(delay / 2);
    return true;
  };

  // Enter selection mode (long press or shift+click)
  const enterSelectionMode = async (photoElement, delay) => {
    // Try shift+click first
    const shiftClickEvent = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      view: window,
      shiftKey: true
    });
    photoElement.dispatchEvent(shiftClickEvent);
    await wait(delay);

    // Check if selection mode is active
    const checkIcon = document.querySelector('[aria-label="Select"]');
    if (checkIcon) {
      return true;
    }

    // Try long press simulation
    const longPressStart = new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
      view: window
    });
    photoElement.dispatchEvent(longPressStart);
    await wait(500); // Long press duration
    const longPressEnd = new MouseEvent('mouseup', {
      bubbles: true,
      cancelable: true,
      view: window
    });
    photoElement.dispatchEvent(longPressEnd);
    await wait(delay);

    return true;
  };

  // Select a photo
  const selectPhoto = async (photoElement, delay) => {
    // Look for the selection checkbox/circle on the photo
    const checkboxSelectors = [
      'button[aria-label="Select"]',
      '[data-selection-mode]',
      '.selection-checkbox',
      'svg[data-selection]'
    ];

    // First, check if there's an explicit select button
    for (const selector of checkboxSelectors) {
      const checkbox = photoElement.querySelector(selector) ||
                       photoElement.closest('[role="listitem"]')?.querySelector(selector);
      if (checkbox) {
        await clickElement(checkbox, delay);
        return true;
      }
    }

    // Try clicking on the photo with hover to reveal checkbox
    photoElement.dispatchEvent(new MouseEvent('mouseenter', {
      bubbles: true,
      view: window
    }));
    await wait(200);

    // Check again for checkbox after hover
    for (const selector of checkboxSelectors) {
      const checkbox = photoElement.querySelector(selector);
      if (checkbox) {
        await clickElement(checkbox, delay);
        return true;
      }
    }

    // If no checkbox found, try clicking the top-left corner (where checkbox usually appears)
    const rect = photoElement.getBoundingClientRect();
    const clickEvent = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: rect.left + 20,
      clientY: rect.top + 20
    });
    photoElement.dispatchEvent(clickEvent);
    await wait(delay);

    return true;
  };

  // Scroll to load more photos
  const scrollToLoadMore = async () => {
    const scrollContainer = document.querySelector('[role="main"]') || document.documentElement;
    const beforeScrollHeight = scrollContainer.scrollHeight;

    scrollContainer.scrollTo({
      top: scrollContainer.scrollHeight,
      behavior: 'smooth'
    });

    await wait(1000);

    // Check if new content loaded
    return scrollContainer.scrollHeight > beforeScrollHeight;
  };

  // Find and click the delete button
  const clickDeleteButton = async (delay) => {
    const deleteSelectors = [
      'button[aria-label="Delete"]',
      'button[aria-label="Move to trash"]',
      '[aria-label="Delete"]',
      '[aria-label="Move to trash"]',
      '[data-delete-button]',
      'button[jsaction*="delete"]'
    ];

    for (const selector of deleteSelectors) {
      const deleteBtn = document.querySelector(selector);
      if (deleteBtn) {
        await clickElement(deleteBtn, delay);
        await wait(delay);

        // Look for confirmation dialog
        const confirmSelectors = [
          'button[aria-label="Move to trash"]',
          '[data-mdc-dialog-action="ok"]',
          'button:contains("Move to trash")',
          '[role="dialog"] button[data-id="EBS5u"]'
        ];

        await wait(500);

        for (const confirmSelector of confirmSelectors) {
          const confirmBtn = document.querySelector(confirmSelector);
          if (confirmBtn) {
            await clickElement(confirmBtn, delay);
            return true;
          }
        }

        // Try to find any button in a dialog that looks like confirmation
        const dialog = document.querySelector('[role="dialog"], [role="alertdialog"]');
        if (dialog) {
          const buttons = dialog.querySelectorAll('button');
          for (const btn of buttons) {
            const text = btn.textContent.toLowerCase();
            if (text.includes('trash') || text.includes('delete') || text.includes('move')) {
              await clickElement(btn, delay);
              return true;
            }
          }
        }

        return true;
      }
    }

    return false;
  };

  // Main process - select and delete photos
  const processPhotos = async (config) => {
    const { cutoffDate, delay, autoScroll, batchSize, deleteAfterSelect } = config;
    const cutoff = new Date(cutoffDate);
    cutoff.setHours(23, 59, 59, 999); // End of the cutoff day

    stats = { selected: 0, deleted: 0, skipped: 0 };
    sendStats();

    let processedIds = new Set();
    let noNewPhotosCount = 0;
    const maxNoNewPhotos = 3;

    sendStatus('Scanning photos...', 0);

    while (!shouldStop) {
      const photos = getPhotoElements();

      if (photos.length === 0) {
        sendStatus('No photos found. Make sure you are in the main photos view.');
        await wait(2000);

        if (autoScroll) {
          const loaded = await scrollToLoadMore();
          if (!loaded) {
            noNewPhotosCount++;
            if (noNewPhotosCount >= maxNoNewPhotos) {
              break;
            }
          } else {
            noNewPhotosCount = 0;
          }
          continue;
        } else {
          break;
        }
      }

      let selectedInBatch = 0;
      let foundNewPhotos = false;

      for (const photo of photos) {
        if (shouldStop) break;

        // Generate unique ID for photo
        const photoId = photo.getAttribute('data-id') ||
                       photo.getAttribute('aria-label') ||
                       photo.outerHTML.substring(0, 100);

        if (processedIds.has(photoId)) {
          continue;
        }

        foundNewPhotos = true;
        processedIds.add(photoId);

        // Check date if possible
        const isAfterCutoff = isPhotoAfterCutoff(photo, cutoff);

        if (isAfterCutoff === false) {
          // Photo is before cutoff, skip it
          stats.skipped++;
          sendStats();
          continue;
        }

        // Select the photo (if date unknown or after cutoff)
        try {
          // First photo needs to enter selection mode
          if (stats.selected === 0) {
            await enterSelectionMode(photo, delay);
          } else {
            await selectPhoto(photo, delay);
          }

          stats.selected++;
          selectedInBatch++;
          sendStats();
          sendStatus(`Selected ${stats.selected} photos...`, null);
          await wait(delay);

          // Delete batch when reaching batch size
          if (deleteAfterSelect && selectedInBatch >= batchSize) {
            sendStatus(`Deleting batch of ${selectedInBatch} photos...`, null);
            const deleted = await clickDeleteButton(delay);
            if (deleted) {
              stats.deleted += selectedInBatch;
              sendStats();
              selectedInBatch = 0;
              await wait(delay * 2); // Extra wait after delete
            }
          }
        } catch (error) {
          console.error('Error processing photo:', error);
          stats.skipped++;
          sendStats();
        }
      }

      // If we have selected photos but haven't reached batch size
      if (deleteAfterSelect && selectedInBatch > 0 && !autoScroll) {
        sendStatus(`Deleting remaining ${selectedInBatch} photos...`, null);
        const deleted = await clickDeleteButton(delay);
        if (deleted) {
          stats.deleted += selectedInBatch;
          sendStats();
        }
      }

      if (!foundNewPhotos) {
        noNewPhotosCount++;
        if (noNewPhotosCount >= maxNoNewPhotos) {
          break;
        }
      } else {
        noNewPhotosCount = 0;
      }

      // Scroll to load more if enabled
      if (autoScroll && !shouldStop) {
        sendStatus('Scrolling to load more photos...', null);
        const loaded = await scrollToLoadMore();
        if (!loaded && !foundNewPhotos) {
          break;
        }
      } else if (!foundNewPhotos) {
        break;
      }
    }

    // Final delete for any remaining selected photos
    if (deleteAfterSelect && stats.selected > stats.deleted) {
      sendStatus('Deleting remaining selected photos...', null);
      await clickDeleteButton(delay);
      stats.deleted = stats.selected;
      sendStats();
    }

    isRunning = false;
    const action = deleteAfterSelect ? 'deleted' : 'selected';
    sendComplete(`Done! ${stats.selected} photos ${action}, ${stats.skipped} skipped.`);
  };

  // Message listener
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'start') {
      if (isRunning) {
        sendError('Process already running');
        return;
      }

      isRunning = true;
      shouldStop = false;

      processPhotos({
        cutoffDate: message.cutoffDate,
        delay: message.delay || 500,
        autoScroll: message.autoScroll !== false,
        batchSize: message.batchSize || 50,
        deleteAfterSelect: message.deleteAfterSelect !== false
      }).catch(error => {
        console.error('Process error:', error);
        sendError(error.message);
        isRunning = false;
      });

      sendResponse({ success: true });
    } else if (message.action === 'stop') {
      shouldStop = true;
      sendResponse({ success: true });
    }

    return true; // Keep message channel open for async response
  });

  console.log('Google Photos Deleter content script loaded');
})();
