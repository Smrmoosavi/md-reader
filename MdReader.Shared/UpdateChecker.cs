using System;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace MdReader;

/// <summary>A published release that is newer than the running build.</summary>
/// <param name="Tag">The tag as the release page shows it, such as <c>v1.7.0</c>.</param>
/// <param name="Page">The release page on GitHub.</param>
public sealed record ReleaseNotice(string Tag, Uri Page);

/// <summary>
/// Looks for a newer release on GitHub. The check is advisory: being offline, a rate limit or an
/// unexpected response simply means no notice is shown, so it never delays or breaks the reader.
/// </summary>
public static class UpdateChecker
{
    private const string LatestReleaseUrl = "https://api.github.com/repos/Smrmoosavi/md-reader/releases/latest";

    private static readonly HttpClient Client = CreateClient();

    /// <summary>Returns the newer published release, or null when this build is current (or the
    /// answer cannot be read).</summary>
    public static async Task<ReleaseNotice?> FindLatestAsync(string currentVersion,
        CancellationToken cancellationToken = default)
    {
        try
        {
            using var response = await Client.GetAsync(LatestReleaseUrl, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                return null;
            }

            var json = await response.Content.ReadAsStringAsync(cancellationToken);
            using var document = JsonDocument.Parse(json);
            var root = document.RootElement;

            // GitHub's "latest" already excludes prereleases, but a draft or a hand-published
            // prerelease must not prompt an update either.
            if (IsTrue(root, "draft") || IsTrue(root, "prerelease"))
            {
                return null;
            }

            var tag = StringProperty(root, "tag_name");
            var page = StringProperty(root, "html_url");
            if (tag is null || page is null)
            {
                return null;
            }

            var published = VersionOf(tag);
            if (published is null)
            {
                return null;
            }

            if (VersionOf(currentVersion) is { } current && published.CompareTo(current) <= 0)
            {
                return null;
            }

            return Uri.TryCreate(page, UriKind.Absolute, out var uri) ? new ReleaseNotice(tag, uri) : null;
        }
        catch (Exception)
        {
            // No network, no DNS, a timeout or a proxy that answers with HTML: stay quiet.
            return null;
        }
    }

    private static HttpClient CreateClient()
    {
        // GitHub rejects requests without a User-Agent, and the JSON API needs its own Accept.
        var client = new HttpClient { Timeout = TimeSpan.FromSeconds(8) };
        client.DefaultRequestHeaders.UserAgent.ParseAdd("MD-Reader");
        client.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
        return client;
    }

    private static bool IsTrue(JsonElement root, string name) =>
        root.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.True;

    private static string? StringProperty(JsonElement root, string name) =>
        root.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

    /// <summary>Reads <c>v1.7.0</c>, <c>1.7.0</c> or <c>1.7.0-rc1</c> into a comparable version;
    /// null for anything that is not a version.</summary>
    private static Version? VersionOf(string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return null;
        }

        var trimmed = text.Trim();
        if (trimmed.StartsWith("v", StringComparison.OrdinalIgnoreCase))
        {
            trimmed = trimmed[1..];
        }

        var suffix = trimmed.IndexOfAny(new[] { '-', '+' });
        if (suffix >= 0)
        {
            trimmed = trimmed[..suffix];
        }

        return Version.TryParse(trimmed, out var version) ? version : null;
    }
}
