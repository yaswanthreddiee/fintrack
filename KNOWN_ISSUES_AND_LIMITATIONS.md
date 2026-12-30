# Known Issues and Limitations

1. **.NET 8 SDK and PostgreSQL Not Installed Locally**: Backend C# compilation (`dotnet build`), xUnit execution (`dotnet test`), EF Core migration generation (`dotnet ef migrations add`), and live PostgreSQL E2E validation could not be executed in this local environment.
2. **Offline Network / Registry**: `npm` registry and external package downloads are restricted in this sandbox, so Playwright/browser E2E packages were not installed.
3. **DigiLocker Integration**: Intentionally postponed per Master Prompt 03 instructions until the complete application is deployed.
4. **PDF Report Formatting**: `SimplePdfGenerator` produces clean ASCII tabular PDF 1.4 reports without external NuGet dependencies; rich branded layouts can be upgraded later if QuestPDF/DinkToPdf is added.
