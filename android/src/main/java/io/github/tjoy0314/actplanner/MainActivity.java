package io.github.tjoy0314.actplanner;

import android.app.Activity;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.*;
import java.io.IOException;

public final class MainActivity extends Activity {
    private WebView editor;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        editor = new WebView(this);
        setContentView(editor);
        if (android.os.Build.VERSION.SDK_INT >= 35) {
            editor.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        WebSettings settings = editor.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        editor.setWebChromeClient(new WebChromeClient());
        editor.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return true;
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                String path = req.getUrl().getPath();
                if ("appassets.androidplatform.net".equals(req.getUrl().getHost())
                        && path != null && path.matches("/(index[.]html|web/[a-z]+[.](js|css)|vendor/dist/pako[.]min[.]js)")) {
                    String mime = path.endsWith(".js") ? "application/javascript"
                            : path.endsWith(".css") ? "text/css" : "text/html";
                    try {
                        return new WebResourceResponse(mime, "UTF-8", getAssets().open(path.substring(1)));
                    } catch (IOException ignored) { }
                }
                return new WebResourceResponse("text/plain", "UTF-8", null);
            }
        });
        editor.loadUrl("https://appassets.androidplatform.net/index.html");
    }

    @Override protected void onDestroy() {
        editor.destroy();
        super.onDestroy();
    }
}
