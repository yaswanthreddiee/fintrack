# Vercel Frontend Deployment — FinTrack

1. Go to [https://vercel.com/](https://vercel.com/) → **Add New Project** → import `yaswanthreddiee/fintrack` (`main` branch).
2. Project Settings:
   - **Framework Preset:** Vite
   - **Root Directory:** `./` (repository root)
   - **Install Command:** `npm ci`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Environment Variables:
   - `VITE_USE_MOCK_API` = `false`
   - `VITE_API_BASE_URL` = `https://<your-render-service>.onrender.com/api`
4. SPA Routing & Security Headers:
   - Already configured in [vercel.json](./vercel.json) (`/(.*) -> /index.html`).
5. Click **Deploy**. After deployment, copy the assigned `https://*.vercel.app` URL into Render's `Frontend__BaseUrl` variable and redeploy Render if needed.
