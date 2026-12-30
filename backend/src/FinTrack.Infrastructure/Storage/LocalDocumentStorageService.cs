using Microsoft.Extensions.Configuration;

namespace FinTrack.Infrastructure.Storage;

public interface IDocumentStorageService
{
    Task<(string StoredFileName, long SizeBytes)> SaveAsync(Stream content, string originalFileName, CancellationToken ct = default);
    Task<Stream?> OpenReadAsync(string storedFileName, CancellationToken ct = default);
    Task DeleteAsync(string storedFileName, CancellationToken ct = default);
}

// Stores documents outside any publicly served frontend or wwwroot directory.
public class LocalDocumentStorageService : IDocumentStorageService
{
    private readonly string _rootPath;

    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".pdf", ".jpg", ".jpeg", ".png", ".webp"
    };

    public const long MaxFileSizeBytes = 10 * 1024 * 1024; // 10 MB

    public LocalDocumentStorageService(IConfiguration config)
    {
        var configured = config["DocumentStorage:LocalRootPath"];
        _rootPath = string.IsNullOrWhiteSpace(configured)
            ? Path.Combine(AppContext.BaseDirectory, "private_uploads")
            : Path.GetFullPath(configured);

        Directory.CreateDirectory(_rootPath);
    }

    public async Task<(string StoredFileName, long SizeBytes)> SaveAsync(Stream content, string originalFileName, CancellationToken ct = default)
    {
        var ext = Path.GetExtension(originalFileName);
        if (string.IsNullOrEmpty(ext) || !AllowedExtensions.Contains(ext))
        {
            throw new InvalidOperationException($"File type '{ext}' is not permitted. Allowed: PDF, JPG, PNG, WEBP.");
        }

        var storedFileName = $"{Guid.NewGuid():N}{ext.ToLowerInvariant()}";
        var fullPath = ResolveSafePath(storedFileName);

        long totalBytes = 0;
        await using (var fs = new FileStream(fullPath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true))
        {
            var buffer = new byte[81920];
            int read;
            while ((read = await content.ReadAsync(buffer, ct)) > 0)
            {
                totalBytes += read;
                if (totalBytes > MaxFileSizeBytes)
                {
                    fs.Close();
                    File.Delete(fullPath);
                    throw new InvalidOperationException("File exceeds maximum allowed size of 10 MB.");
                }
                await fs.WriteAsync(buffer.AsMemory(0, read), ct);
            }
        }

        return (storedFileName, totalBytes);
    }

    public Task<Stream?> OpenReadAsync(string storedFileName, CancellationToken ct = default)
    {
        var fullPath = ResolveSafePath(storedFileName);
        if (!File.Exists(fullPath)) return Task.FromResult<Stream?>(null);
        Stream stream = new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, true);
        return Task.FromResult<Stream?>(stream);
    }

    public Task DeleteAsync(string storedFileName, CancellationToken ct = default)
    {
        var fullPath = ResolveSafePath(storedFileName);
        if (File.Exists(fullPath)) File.Delete(fullPath);
        return Task.CompletedTask;
    }

    private string ResolveSafePath(string storedFileName)
    {
        var fileNameOnly = Path.GetFileName(storedFileName);
        var fullPath = Path.GetFullPath(Path.Combine(_rootPath, fileNameOnly));
        if (!fullPath.StartsWith(_rootPath, StringComparison.Ordinal))
        {
            throw new UnauthorizedAccessException("Invalid storage path.");
        }
        return fullPath;
    }
}
