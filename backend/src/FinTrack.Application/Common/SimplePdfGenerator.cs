using System.Text;

namespace FinTrack.Application.Common;

// Minimal pure-C# PDF 1.4 text table generator for clean backend PDF report exports.
public static class SimplePdfGenerator
{
    public static byte[] BuildTextReport(string title, string subtitle, IReadOnlyList<string> lines)
    {
        var objects = new List<string>();

        // 1: Catalog, 2: Pages, 3: Font (Courier for aligned columns), 4+: Page + Content pairs
        var pageCount = Math.Max(1, (int)Math.Ceiling(lines.Count / 46.0));
        var pageObjIds = new List<int>();
        for (int i = 0; i < pageCount; i++) pageObjIds.Add(4 + i * 2);

        objects.Add("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
        objects.Add($"2 0 obj\n<< /Type /Pages /Kids [{string.Join(" ", pageObjIds.Select(id => $"{id} 0 R"))}] /Count {pageCount} >>\nendobj\n");
        objects.Add("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n");

        for (int p = 0; p < pageCount; p++)
        {
            var pageId = 4 + p * 2;
            var contentId = pageId + 1;
            var sb = new StringBuilder();
            sb.AppendLine("BT");
            sb.AppendLine("/F1 13 Tf");
            sb.AppendLine("40 755 Td");
            sb.AppendLine($"({EscapePdf(title)}) Tj");
            sb.AppendLine("/F1 9 Tf");
            sb.AppendLine("0 -16 Td");
            sb.AppendLine($"({EscapePdf(subtitle)} | Page {p + 1} of {pageCount}) Tj");
            sb.AppendLine("0 -22 Td");

            var slice = lines.Skip(p * 46).Take(46);
            foreach (var line in slice)
            {
                sb.AppendLine($"({EscapePdf(line)}) Tj");
                sb.AppendLine("0 -14 Td");
            }
            sb.AppendLine("ET");

            var streamContent = sb.ToString();
            var streamLen = Encoding.ASCII.GetByteCount(streamContent);

            objects.Add($"{pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {contentId} 0 R >>\nendobj\n");
            objects.Add($"{contentId} 0 obj\n<< /Length {streamLen} >>\nstream\n{streamContent}endstream\nendobj\n");
        }

        var pdf = new StringBuilder();
        pdf.Append("%PDF-1.4\n");
        var offsets = new List<int> { 0 };
        foreach (var obj in objects)
        {
            offsets.Add(Encoding.ASCII.GetByteCount(pdf.ToString()));
            pdf.Append(obj);
        }

        var xrefStart = Encoding.ASCII.GetByteCount(pdf.ToString());
        pdf.Append($"xref\n0 {offsets.Count}\n");
        pdf.Append("0000000000 65535 f \n");
        for (int i = 1; i < offsets.Count; i++)
        {
            pdf.Append($"{offsets[i]:D10} 00000 n \n");
        }
        pdf.Append($"trailer\n<< /Size {offsets.Count} /Root 1 0 R >>\nstartxref\n{xrefStart}\n%%EOF\n");

        return Encoding.ASCII.GetBytes(pdf.ToString());
    }

    private static string EscapePdf(string text)
    {
        var ascii = new string(text.Select(c => c >= 32 && c <= 126 ? c : '?').ToArray());
        return ascii.Replace("\\", "\\\\").Replace("(", "\\(").Replace(")", "\\)");
    }
}
