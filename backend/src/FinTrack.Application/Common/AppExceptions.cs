namespace FinTrack.Application.Common;

public class AppException : Exception
{
    public int StatusCode { get; }
    public string? Code { get; }

    public AppException(string message, int statusCode = 400, string? code = null) : base(message)
    {
        StatusCode = statusCode;
        Code = code;
    }
}

public class NotFoundException : AppException
{
    public NotFoundException(string message) : base(message, 404, "NOT_FOUND") { }
}

public class ConflictException : AppException
{
    public ConflictException(string message, string? code = "CONFLICT") : base(message, 409, code) { }
}

public class ForbiddenException : AppException
{
    public ForbiddenException(string message) : base(message, 403, "FORBIDDEN") { }
}

public class UnauthorizedAppException : AppException
{
    public UnauthorizedAppException(string message) : base(message, 401, "UNAUTHORIZED") { }
}

public record PaginatedResult<T>(
    IReadOnlyList<T> Items,
    int Total,
    int Page,
    int PageSize,
    int TotalPages
);

public static class FinancialMath
{
    // Exact decimal math — never use float or double for financial values.
    public static decimal CalculateCharge(decimal originalAmount, decimal appliedPercentage)
    {
        return Math.Round((originalAmount * appliedPercentage) / 100m, 2, MidpointRounding.AwayFromZero);
    }

    public static string MaskCardLastFour(string input)
    {
        var digits = new string(input.Where(char.IsDigit).ToArray());
        var lastFour = digits.Length >= 4 ? digits[^4..] : digits.PadLeft(4, '0');
        return $"•••• •••• •••• {lastFour}";
    }

    public static string ExtractLastFour(string input)
    {
        var digits = new string(input.Where(char.IsDigit).ToArray());
        return digits.Length >= 4 ? digits[^4..] : digits.PadLeft(4, '0');
    }

    public static string MaskAccountLastFour(string input)
    {
        var digits = new string(input.Where(char.IsDigit).ToArray());
        var lastFour = digits.Length >= 4 ? digits[^4..] : digits.PadLeft(4, '0');
        return $"XXXXXXXX{lastFour}";
    }
}
