# Google Photos Bulk Deleter

A Chrome extension to select and delete Google Photos taken after a specific date, helping you save storage space.

## Features

- **Date-based filtering**: Delete photos taken after a specified date (default: June 1, 2021)
- **Batch processing**: Process photos in configurable batches
- **Auto-scroll**: Automatically loads more photos as it processes
- **Selection-only mode**: Preview what will be deleted without actually deleting
- **Progress tracking**: Real-time stats showing selected, deleted, and skipped photos
- **Configurable delay**: Adjust processing speed for reliability

## Installation

### From Source (Developer Mode)

1. Clone or download this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable **Developer mode** (toggle in top right)
4. Click **Load unpacked**
5. Select the folder containing this extension
6. The extension icon will appear in your Chrome toolbar

## Usage

1. Navigate to [Google Photos](https://photos.google.com)
2. Click the extension icon in your toolbar
3. Set your desired cutoff date (photos taken **after** this date will be deleted)
4. Adjust settings as needed:
   - **Delay**: Time between actions (slower = more reliable)
   - **Auto-scroll**: Enable to process your entire library
   - **Batch size**: Number of photos to select before deleting
5. Click **Start Deletion Process** to begin

### Options

| Option | Description | Default |
|--------|-------------|---------|
| Cutoff Date | Photos taken after this date will be deleted | June 1, 2021 |
| Delay | Milliseconds between actions | 500ms |
| Auto-scroll | Load more photos automatically | Enabled |
| Batch size | Photos to select per deletion batch | 50 |

### Buttons

- **Start Deletion Process**: Begin selecting and deleting photos
- **Select Only (No Delete)**: Select photos without deleting (for preview)
- **Stop**: Halt the current operation

## Important Notes

- **Backup your photos first!** Deleted photos go to Trash and are permanently deleted after 60 days
- This extension interacts with Google Photos' web interface, which may change without notice
- If the extension stops working after a Google Photos update, check for updates to this extension
- Processing large libraries may take a significant amount of time
- Google may rate-limit rapid actions; increase the delay if you encounter issues

## Troubleshooting

### Extension not working?

1. Make sure you're on `photos.google.com` (not a different Google domain)
2. Refresh the Google Photos page
3. Try increasing the delay setting
4. Check the browser console for errors (F12 > Console)

### Photos not being selected?

Google Photos' UI may have changed. The extension relies on specific DOM elements which Google may update. Please report issues on the GitHub repository.

### Rate limiting?

If Google Photos becomes unresponsive:
1. Stop the extension
2. Wait a few minutes
3. Increase the delay setting (try 1000-2000ms)
4. Resume processing

## Privacy

This extension:
- Only runs on `photos.google.com`
- Does not collect any personal data
- Does not send data to external servers
- All operations happen locally in your browser

## Disclaimer

This extension is provided as-is. Use at your own risk. The author is not responsible for any data loss. Always backup important photos before using this tool.

## License

MIT License - See [LICENSE](LICENSE) for details
