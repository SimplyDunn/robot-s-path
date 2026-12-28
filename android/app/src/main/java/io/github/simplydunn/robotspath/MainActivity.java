package io.github.simplydunn.robotspath;

import android.os.Bundle;
import android.os.Environment;
import com.getcapacitor.BridgeActivity;
import java.io.File;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        deleteOldCameraPhotos();
        super.onCreate(savedInstanceState);
    }

    /**
     * Capacitor saves each photo taken from the app as Pictures/JPEG_*.jpg in the app's private
     * storage and never removes it. The app has finished with them by the next start, and the
     * privacy policy says they are deleted then.
     */
    private void deleteOldCameraPhotos() {
        File folder = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
        File[] photos = folder == null ? null : folder.listFiles((dir, name) -> name.startsWith("JPEG_") && name.endsWith(".jpg"));
        if (photos == null) return;
        for (File photo : photos) photo.delete();
    }
}
