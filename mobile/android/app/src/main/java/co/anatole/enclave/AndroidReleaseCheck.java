package co.anatole.enclave;

import android.os.SystemClock;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONException;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;

/** Fixed-purpose, native read-only release lookup. No renderer data or URLs enter here. */
final class AndroidReleaseCheck {
    private static final String API = "https://api.github.com/repos/hopeugetherpes/enclave/releases?per_page=100";
    private static final String RELEASES = "https://github.com/hopeugetherpes/enclave/releases/";
    private static final int MAX_BYTES = 8 * 1024 * 1024;
    private static final Pattern VERSION = Pattern.compile("(0|[1-9][0-9]{0,8})\\.(0|[1-9][0-9]{0,8})\\.(0|[1-9][0-9]{0,8})(?:-(alpha|beta|rc)\\.(0|[1-9][0-9]{0,8}))?");

    static final class Release {
        final String version;
        final String url;
        Release(String version) {
            this.version = version;
            this.url = RELEASES + "tag/android-v" + version;
        }
    }

    private static int[] parse(String version) {
        if (version == null) return null;
        Matcher m = VERSION.matcher(version);
        if (!m.matches()) return null;
        String channel = m.group(4);
        int rank = channel == null ? 3 : "alpha".equals(channel) ? 0 : "beta".equals(channel) ? 1 : 2;
        return new int[] { Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)),
            Integer.parseInt(m.group(3)), rank, channel == null ? 0 : Integer.parseInt(m.group(5)) };
    }

    private static int compare(int[] a, int[] b) {
        for (int i = 0; i < a.length; i++) {
            int order = Integer.compare(a[i], b[i]);
            if (order != 0) return order;
        }
        return 0;
    }

    static Release newerRelease(String installed, JSONArray releases) throws JSONException {
        int[] bestVersion = parse(installed);
        if (bestVersion == null) throw new JSONException("Invalid installed version");
        Release best = null;
        for (int i = 0; i < releases.length(); i++) {
            JSONObject release = releases.optJSONObject(i);
            if (release == null || !Boolean.FALSE.equals(release.opt("draft"))) continue;
            String tag = release.optString("tag_name", "");
            if (!tag.startsWith("android-v")) continue;
            String version = tag.substring("android-v".length());
            int[] candidate = parse(version);
            if (candidate == null || compare(candidate, bestVersion) <= 0) continue;
            JSONArray assets = release.optJSONArray("assets");
            if (assets == null) continue;
            String filename = "Enclave-Android-" + version + ".apk";
            String expectedUrl = RELEASES + "download/" + tag + "/" + filename;
            for (int a = 0; a < assets.length(); a++) {
                JSONObject asset = assets.optJSONObject(a);
                if (asset != null && filename.equals(asset.optString("name"))
                        && "uploaded".equals(asset.optString("state"))
                        && asset.optLong("size", 0) > 0
                        && expectedUrl.equals(asset.optString("browser_download_url"))) {
                    best = new Release(version);
                    bestVersion = candidate;
                    break;
                }
            }
        }
        return best;
    }

    static Release check(String installed) throws IOException, JSONException {
        HttpsURLConnection connection = (HttpsURLConnection) new URL(API).openConnection();
        connection.setRequestMethod("GET");
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(5000);
        connection.setReadTimeout(5000);
        connection.setUseCaches(false);
        connection.setRequestProperty("Accept", "application/vnd.github+json");
        connection.setRequestProperty("User-Agent", "Enclave Android");
        long deadline = SystemClock.elapsedRealtime() + 12000;
        try {
            if (connection.getResponseCode() != 200) throw new IOException("GitHub releases unavailable");
            try (InputStream input = connection.getInputStream();
                 ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (SystemClock.elapsedRealtime() > deadline || count > MAX_BYTES - output.size())
                        throw new IOException("Release response exceeded limits");
                    output.write(buffer, 0, count);
                }
                return newerRelease(installed, new JSONArray(new String(output.toByteArray(), StandardCharsets.UTF_8)));
            }
        } finally {
            connection.disconnect();
        }
    }

    private AndroidReleaseCheck() {}
}
