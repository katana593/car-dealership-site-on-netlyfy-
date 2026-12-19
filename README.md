# Car dealership website

Storefront, owner admin panel, and backend, all deployed on Netlify.

- `public/index.html` is the customer-facing website.
- `public/admin.html` (at `/admin.html`) is where you post, edit, and delete vehicles and change your branding.
- `netlify/functions/api.mjs` is the backend. Data and photos are stored in Netlify Blobs (no separate database needed).

## Deploy to Netlify

1. Put this folder in a GitHub repository (or use the Netlify CLI).
2. In Netlify, choose **Add new site > Import an existing project** and select the repo. The settings in `netlify.toml` are picked up automatically.
3. Before or after the first deploy, go to **Site configuration > Environment variables** and add:
   - `ADMIN_PASSWORD` = a long password only you know
4. Redeploy if you added the variable after the first deploy.
5. Open `https://YOUR-SITE.netlify.app/admin.html`, log in, and post your first vehicle.

### CLI option

```sh
npm install -g netlify-cli
npm install
netlify login
netlify init
netlify env:set ADMIN_PASSWORD "your-long-password"
netlify deploy --prod
```

### Test locally

```sh
npm install
ADMIN_PASSWORD=test netlify dev
```

## Custom domain

In Netlify, go to **Domain management > Add a domain**.

## Notes

- Contact email defaults to ayubronokatanaoffshore@gmail.com and location to Diamond Plaza. Change both any time under **Branding and contact** in the admin panel.
- Photos are resized to 1600 px in your browser before upload to keep the site fast.
