package co.anatole.enclave;

import android.os.SystemClock;
import android.content.pm.PackageManager;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class OfflineSmokeTest {
    private String js(ActivityScenario<MainActivity> scenario, String script) throws Exception {
        return js(scenario, script, 30);
    }
    private String js(ActivityScenario<MainActivity> scenario, String script, long timeoutSeconds) throws Exception {
        CountDownLatch latch = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        scenario.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(script, value -> {
            result.set(value); latch.countDown();
        }));
        assertTrue("WebView evaluation timed out after " + timeoutSeconds + " seconds", latch.await(timeoutSeconds, TimeUnit.SECONDS));
        return result.get();
    }
    private void until(ActivityScenario<MainActivity> scenario, String script) throws Exception {
        until(scenario, script, 90);
    }
    private void until(ActivityScenario<MainActivity> scenario, String script, long timeoutSeconds) throws Exception {
        long end = SystemClock.elapsedRealtime() + TimeUnit.SECONDS.toMillis(timeoutSeconds);
        do {
            long remainingSeconds = Math.max(1, TimeUnit.MILLISECONDS.toSeconds(end - SystemClock.elapsedRealtime()));
            if ("true".equals(js(scenario, script, remainingSeconds))) return;
            SystemClock.sleep(350);
        } while (SystemClock.elapsedRealtime() < end);
        fail("WebView did not satisfy within " + timeoutSeconds + " seconds: " + script);
    }
    private void click(ActivityScenario<MainActivity> scenario, String label) throws Exception {
        boolean crypto = label.equals("Encrypt File") || label.equals("Decrypt File");
        long timeout = crypto || label.startsWith("Download ") ? 240 : 90;
        String button = "Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === '" + label + "' && !b.disabled)";
        until(scenario, "!!(" + button + ")", timeout);
        // Argon2id is deliberately expensive and can occupy the WebView JS thread on a CI emulator.
        // Keep the real click and bounded timeout; never reduce the KDF parameters or skip the round trip.
        js(scenario, "(" + button + ").click()", crypto ? 240 : 30);
    }
    private void load(ActivityScenario<MainActivity> scenario, String blobExpression) throws Exception {
        until(scenario, "!!document.querySelector('input[type=file]')");
        js(scenario, "(()=>{const input=document.querySelector('input[type=file]');const files=new DataTransfer();files.items.add(" + blobExpression + ");input.files=files.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()");
        until(scenario, "!!document.querySelector('input[type=password]')");
        js(scenario, "(()=>{const input=document.querySelector('input[type=password]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Enclave-Android-Smoke-123!');input.dispatchEvent(new Event('input',{bubbles:true}));})()");
    }
    @Test public void localRendererAndPasswordRoundTrip() throws Exception {
        var context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals(PackageManager.PERMISSION_GRANTED, context.checkSelfPermission("android.permission.INTERNET"));
        assertEquals(PackageManager.PERMISSION_DENIED, context.checkSelfPermission("android.permission.REQUEST_INSTALL_PACKAGES"));
        assertEquals(PackageManager.PERMISSION_DENIED, context.checkSelfPermission("android.permission.MANAGE_EXTERNAL_STORAGE"));
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            until(scenario, "document.body?.innerText.includes('Secure File Encryption') && document.querySelector('main')?.dataset.enclaveReady === 'true' && !!window.Capacitor?.Plugins?.EnclaveFiles && window.isSecureContext");
            scenario.onActivity(activity -> assertTrue(activity.getBridge().getWebView().getSettings().getBlockNetworkLoads()));
            assertEquals("true", js(scenario, "!!window.Capacitor?.Plugins?.EnclaveUpdates && !!document.querySelector('button[aria-label=\"Update settings\"]')"));
            assertEquals("true", js(scenario, "document.documentElement.classList.contains('dark')"));
            assertEquals("true", js(scenario, "!document.body.innerText.includes('100% Client-Side Processing')"));
            click(scenario, "Decryption");
            until(scenario, "document.body.innerText.includes('Choose a file to decrypt')");
            click(scenario, "Encryption");
            until(scenario, "document.body.innerText.includes('Choose a file to encrypt')");
            // Verify the live native bridge rejects writes outside a picker-created session.
            js(scenario, "window.rejected=false;Capacitor.Plugins.EnclaveFiles.write({id:'invalid',data:'AA=='}).catch(()=>window.rejected=true)");
            until(scenario, "window.rejected===true");
            // Capture output at the Android bridge boundary for a byte-for-byte crypto round trip.
            js(scenario, "window.originalNativePromise=Capacitor.nativePromise;window.saved=[];Capacitor.nativePromise=async function(p,m,o){if(p!=='EnclaveFiles')return window.originalNativePromise(p,m,o);if(m==='begin'){window.saved=[];return{id:'test'}}if(m==='write'){window.saved.push(o.data)}if(m==='finish'){window.savedFinished=true}};");
            load(scenario, "new File(['Android local crypto smoke test'], 'smoke.txt')");
            click(scenario, "Encrypt File");
            click(scenario, "Download Encrypted File");
            until(scenario, "window.savedFinished===true && window.saved.length>0");
            js(scenario, "window.encrypted=Uint8Array.from(atob(window.saved.join('')),c=>c.charCodeAt(0));window.savedFinished=false");
            click(scenario, "Decryption");
            until(scenario, "document.body.innerText.includes('Choose a file to decrypt')");
            load(scenario, "new File([window.encrypted], 'smoke.txt.encrypted')");
            click(scenario, "Decrypt File");
            click(scenario, "Download Decrypted File");
            until(scenario, "window.savedFinished===true");
            assertEquals("true", js(scenario, "atob(window.saved.join(''))==='Android local crypto smoke test'"));
            // The real Android SAF picker is exercised for cancellation, without creating a document.
            js(scenario, "Capacitor.nativePromise=window.originalNativePromise;window.pickerCancelled=false;Capacitor.Plugins.EnclaveFiles.begin({name:'cancel-test.encrypted',size:'1'}).then(r=>window.pickerCancelled=r.cancelled===true)");
            SystemClock.sleep(2500);
            InstrumentationRegistry.getInstrumentation().getUiAutomation().executeShellCommand("input keyevent 4").close();
            until(scenario, "window.pickerCancelled===true");
        }
    }
}
