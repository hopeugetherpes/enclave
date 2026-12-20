package co.anatole.enclave;

import android.content.Context;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class AndroidReleaseCheckTest {
    private JSONObject release(String tag, String filename, boolean draft, String url) throws Exception {
        JSONObject asset = new JSONObject().put("name", filename).put("state", "uploaded")
            .put("size", 12345).put("browser_download_url", url);
        return new JSONObject().put("tag_name", tag).put("draft", draft)
            .put("prerelease", tag.contains("-beta.")).put("assets", new JSONArray().put(asset));
    }

    private JSONObject androidRelease(String version, boolean draft) throws Exception {
        String tag = "android-v" + version;
        String name = "Enclave-Android-" + version + ".apk";
        return release(tag, name, draft,
            "https://github.com/hopeugetherpes/enclave/releases/download/" + tag + "/" + name);
    }

    @Test public void selectsNewestPublishedAndroidApkIncludingBetas() throws Exception {
        JSONArray releases = new JSONArray()
            .put(androidRelease("0.1.0-beta.2", false))
            .put(androidRelease("0.1.0-beta.10", false))
            .put(androidRelease("0.1.0-beta.3", false))
            .put(androidRelease("99.0.0", true))
            .put(release("desktop-v99.0.0", "Enclave-Android-99.0.0.apk", false, "https://github.com/"))
            .put(release("android-v98.0.0", "SHA256SUMS", false, "https://github.com/"))
            .put(release("android-v97.0.0", "Enclave-Android-97.0.0.apk", false, "https://evil.example/"))
            .put(new JSONObject().put("tag_name", "android-v96.0.0").put("draft", false));
        AndroidReleaseCheck.Release result = AndroidReleaseCheck.newerRelease("0.1.0-beta.1", releases);
        assertNotNull(result);
        assertEquals("0.1.0-beta.10", result.version);
        assertEquals("https://github.com/hopeugetherpes/enclave/releases/tag/android-v0.1.0-beta.10", result.url);
        assertNull(AndroidReleaseCheck.newerRelease("0.1.0-beta.10", releases));
    }

    @Test public void handlesReleaseOrderingAndInvalidAssets() throws Exception {
        JSONArray releases = new JSONArray().put(androidRelease("0.1.0", false))
            .put(androidRelease("0.1.0-rc.3", false));
        assertEquals("0.1.0", AndroidReleaseCheck.newerRelease("0.1.0-rc.1", releases).version);
        assertNull(AndroidReleaseCheck.newerRelease("0.1.0", releases));
        JSONObject bad = androidRelease("1.0.0", false);
        bad.getJSONArray("assets").getJSONObject(0).put("state", "new");
        assertNull(AndroidReleaseCheck.newerRelease("0.1.0", new JSONArray().put(bad)));
        assertNull(AndroidReleaseCheck.newerRelease("0.1.0", new JSONArray().put(androidRelease("01.0.0", false))));
    }

    @Test public void disabledLaunchCheckDoesNotRecordAnAttempt() {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        var preferences = context.getSharedPreferences(MainActivity.UPDATE_PREFS, Context.MODE_PRIVATE);
        preferences.edit().clear().putBoolean(MainActivity.CHECK_AT_LAUNCH, false).commit();
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            scenario.onActivity(activity -> {
                assertFalse(preferences.getBoolean(MainActivity.CHECK_AT_LAUNCH, true));
                assertFalse(preferences.contains("last_attempt"));
                assertTrue(activity.getBridge().getWebView().getSettings().getBlockNetworkLoads());
            });
        } finally {
            preferences.edit().clear().commit();
        }
    }
}
