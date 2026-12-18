# Spendwise

A lightweight spending tracker that runs in your browser—no installation or account required.

## Run it

Serve this folder with any static file server so browser storage works reliably. For example:

```sh
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Use it

- Add a spending with its amount, category, date, and an optional note.
- Create or delete categories from **Manage categories**. Spendings in a deleted category stay in your history as **Uncategorized**.
- Review totals by category and filter with the date presets or custom start and end dates.
- Delete an individual spending from the activity list.

Spendings and categories are saved in this browser's local storage and remain after closing the app. They are not synced to other devices or browsers. Amounts are displayed in USD.
