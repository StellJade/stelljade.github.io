package io.github.stelljade.study;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** tothetop App：全屏打开线上网站，内容和网站实时同步；断网时用网站自己的离线缓存。 */
public class MainActivity extends Activity {
    static final String HOST = "stelljade.github.io";
    static final String HOME = "https://" + HOST + "/";

    private WebView web;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#2f6fde"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#f6f6f3"));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setUserAgentString(s.getUserAgentString() + " ToTheTop/2.0 StudyApp/2.0");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equalsIgnoreCase(u.getHost())) return false;      // 站内页面在 App 里打开
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); }  // 「编辑」等外部链接交给手机浏览器
                catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) {
                    v.loadDataWithBaseURL(HOME, ERROR_HTML, "text/html", "utf-8", null);
                }
            }
        });

        if (saved != null) web.restoreState(saved);
        else web.loadUrl(HOME);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    static final String ERROR_HTML =
        "<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'>"
        + "<body style='font-family:sans-serif;background:#f6f6f3;color:#333;text-align:center;padding:30vh 24px 0'>"
        + "<h2>网络连不上</h2><p style='color:#777'>连上网后点下面重新打开。<br>打开过的页面断网时也能看。</p>"
        + "<p><a href='" + HOME + "' style='display:inline-block;margin-top:12px;padding:10px 28px;border-radius:10px;"
        + "background:#2f6fde;color:#fff;text-decoration:none'>重新打开</a></p></body>";
}
