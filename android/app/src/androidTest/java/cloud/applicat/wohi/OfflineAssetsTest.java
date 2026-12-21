package cloud.applicat.wohi;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.InputStream;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class OfflineAssetsTest {
    @Test
    public void includesOfflineDictionaries() throws Exception {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("cloud.applicat.wohi", context.getPackageName());
        String[] assets = { "index.html", "native.js", "offline/engine.js",
            "offline/manifest.json", "offline/en/index-0.json", "offline/ja/index-0.json" };
        for (String path : assets) {
            try (InputStream stream = context.getAssets().open("public/" + path)) {
                assertTrue(path, stream.read() != -1);
            }
        }
    }
}
