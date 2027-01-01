package io.github.tjoy0314.actplanner;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.*;
import java.io.IOException;

public final class MainActivity extends Activity {
    private WebView editor;

    private final class ShareBridge {
        @JavascriptInterface public boolean shareCode(String code) {
            // Leave room for the chooser and parcel overhead in the Binder transaction.
            if (code == null || code.length() > 100000 || !code.matches("#/data:[A-Za-z0-9_-]+"))
                return false;
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                Intent send = new Intent(Intent.ACTION_SEND)
                        .setType("text/plain").putExtra(Intent.EXTRA_TEXT, code);
                try {
                    startActivity(Intent.createChooser(send, "프로젝트 코드 공유"));
                } catch (RuntimeException unavailable) {
                    editor.evaluateJavascript("showCopyDialog(" + org.json.JSONObject.quote(code) + ")", null);
                }
            });
            return true;
        }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        editor = new WebView(this);
        android.widget.FrameLayout root = new android.widget.FrameLayout(this);
        root.setBackgroundColor(0xff192b46);
        root.addView(editor);
        setContentView(root);
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            android.view.WindowInsetsController controller = getWindow().getInsetsController();
            controller.show(WindowInsets.Type.statusBars());
            controller.setSystemBarsAppearance(0,
                    android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS);
        }
        if (android.os.Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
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
        editor.addJavascriptInterface(new ShareBridge(), "ActPlanner");
        editor.setWebChromeClient(new WebChromeClient());
        editor.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return true;
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                String path = req.getUrl().getPath();
                if ("appassets.androidplatform.net".equals(req.getUrl().getHost())
                        && path != null && path.matches("/(index[.]html|web/[a-z]+[.](js|css|svg)|vendor/dist/pako[.]min[.]js)")) {
                    String mime = path.endsWith(".js") ? "application/javascript"
                            : path.endsWith(".svg") ? "image/svg+xml"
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
