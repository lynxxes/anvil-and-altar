# Anvil & Altar

Official static blog for **Anvil & Altar** by Colin Schwager, built in the spirit of *Iron & Ether* and *Stone & Smoke*.

## Deploy to GitHub Pages

1. Create a new repository on GitHub (for example, `anvil-and-altar`).
2. Upload all files from this folder (`index.html`, `.nojekyll`, `assets/`, and `README.md`) to the `main` branch.
3. In your repository, go to **Settings > Pages**.
4. Under **Source**, choose **Deploy from a branch**, select `main` and `/ (root)`, then click **Save**.
5. Your site will be live at `https://<your-github-username>.github.io/anvil-and-altar/`.

## Adding New Dispatches

New articles live in the `DISPATCHES` array inside `index.html`. Each entry includes `id`, `title`, `subtitle`, `pillars`, `date`, `readTime`, `featured`, and `body`.
