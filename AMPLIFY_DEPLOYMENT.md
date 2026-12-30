# AWS Amplify Frontend Deployment — FinTrack

1. Open **AWS Amplify Hosting** in the AWS Console ([https://aws.amazon.com/amplify/](https://aws.amazon.com/amplify/)).
2. Click **Create new app** → **GitHub** → authorize AWS Amplify → select repository `yaswanthreddiee/fintrack` and branch `main`.
3. Amplify automatically detects [amplify.yml](./amplify.yml) at the repository root:
   - `preBuild`: `npm ci`
   - `build`: `npm run build`
   - `artifacts.baseDirectory`: `dist`
4. Under **Environment variables**, add **only** these public values (never backend secrets):
   - `VITE_USE_MOCK_API` = `false`
   - `VITE_API_BASE_URL` = `https://<YOUR-ECS-API-DOMAIN>/api`
5. Configure **Rewrites and redirects** for React Router SPA fallback:
   - Source: `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json)$)([^.]+$)/>`
   - Target: `/index.html`
   - Type: `200 (Rewrite)`
6. Deploy and verify login, nested route refreshes, and zero mixed-content/CORS errors.
