using Avalonia.Media;
using Avalonia.Media.Immutable;

namespace MdReader.Rendering;

/// <summary>
/// The colours a document is drawn with. The renderer builds plain controls, so the palette is
/// handed to it instead of resolved from the theme, which keeps the PDF export on white paper.
/// </summary>
public sealed class MarkdownPalette
{
    public required IBrush Text { get; init; }
    public required IBrush Muted { get; init; }
    public required IBrush Link { get; init; }
    public required IBrush Rule { get; init; }
    public required IBrush CodeBackground { get; init; }
    public required IBrush CodeBorder { get; init; }
    public required IBrush InlineCodeBackground { get; init; }
    public required IBrush QuoteBorder { get; init; }
    public required IBrush TableBorder { get; init; }
    public required IBrush TableHeaderBackground { get; init; }
    public required IBrush Search { get; init; }

    // Code highlighting.
    public required IBrush Keyword { get; init; }
    public required IBrush String { get; init; }
    public required IBrush Comment { get; init; }
    public required IBrush Number { get; init; }
    public required IBrush Type { get; init; }

    public static MarkdownPalette Light { get; } = new()
    {
        Text = Frozen(0x0B, 0x16, 0x26),
        Muted = Frozen(0x55, 0x6A, 0x82),
        Link = Frozen(0x0A, 0x7C, 0x9A),
        Rule = Frozen(0xDC, 0xE7, 0xF3),
        CodeBackground = Frozen(0xF1, 0xF6, 0xFB),
        CodeBorder = Frozen(0xE1, 0xEA, 0xF4),
        InlineCodeBackground = Frozen(0xEA, 0xF1, 0xF9),
        QuoteBorder = Frozen(0xC9, 0xD8, 0xE8),
        TableBorder = Frozen(0xDC, 0xE7, 0xF3),
        TableHeaderBackground = Frozen(0xF2, 0xF7, 0xFC),
        Search = Frozen(0xFF, 0xE7, 0xA3),
        Keyword = Frozen(0xB3, 0x26, 0x3B),
        String = Frozen(0x0A, 0x5C, 0x7A),
        Comment = Frozen(0x6C, 0x7F, 0x95),
        Number = Frozen(0x1B, 0x5F, 0xC4),
        Type = Frozen(0x70, 0x48, 0xC6),
    };

    public static MarkdownPalette Dark { get; } = new()
    {
        Text = Frozen(0xE6, 0xEE, 0xF8),
        Muted = Frozen(0x93, 0xA4, 0xBA),
        Link = Frozen(0x5A, 0xE0, 0xF0),
        Rule = Frozen(0x1B, 0x26, 0x37),
        CodeBackground = Frozen(0x0C, 0x14, 0x21),
        CodeBorder = Frozen(0x1B, 0x26, 0x37),
        InlineCodeBackground = Frozen(0x16, 0x20, 0x2F),
        QuoteBorder = Frozen(0x24, 0x34, 0x4A),
        TableBorder = Frozen(0x1B, 0x26, 0x37),
        TableHeaderBackground = Frozen(0x10, 0x1A, 0x28),
        Search = Frozen(0x3A, 0x2C, 0x10),
        Keyword = Frozen(0xFF, 0x8C, 0x9E),
        String = Frozen(0x88, 0xE6, 0xFF),
        Comment = Frozen(0x71, 0x83, 0x9A),
        Number = Frozen(0x8A, 0xB8, 0xFF),
        Type = Frozen(0xC9, 0xA7, 0xFF),
    };

    public static MarkdownPalette For(bool dark) => dark ? Dark : Light;

    private static IBrush Frozen(byte r, byte g, byte b) =>
        new ImmutableSolidColorBrush(Color.FromRgb(r, g, b));
}
