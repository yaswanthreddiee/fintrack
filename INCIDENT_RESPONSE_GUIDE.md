# Incident Response Guide

| Incident | Immediate Action | Recovery |
| --- | --- | --- |
| **Backend down / 5xx spike** | Inspect Serilog logs & `/health` | Roll back to previous container tag |
| **Frontend deploy broken** | Check browser console & SPA fallback | Promote previous deployment in host |
| **Database unreachable** | Check managed PG status & connection string | Restore connectivity; verify `/health` |
| **Failed migration** | Halt API deployment immediately | Restore pre-migration backup on staging first; apply fix |
| **Suspected credential leak** | Rotate `Jwt__SecretKey` & DB password | Revoke all `refresh_tokens`; audit `audit_logs` |
| **Accidental record edit** | Do **not** delete financial rows | Record compensating correction with audit entry |
