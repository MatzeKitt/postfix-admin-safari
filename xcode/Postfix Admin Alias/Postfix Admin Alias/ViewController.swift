//
//  ViewController.swift
//  Postfix Admin Alias
//
//  Created by Matthias Kittsteiner on 24.10.26.
//

import Cocoa
import SafariServices
import WebKit

let extensionBundleIdentifier = "yt.epiph.PostfixAdminAlias.Extension"

class ViewController: NSViewController, WKNavigationDelegate, WKScriptMessageHandler {

    @IBOutlet var webView: WKWebView!

    override func viewDidLoad() {
        super.viewDidLoad()

        self.webView.navigationDelegate = self

        self.webView.configuration.userContentController.add(self, name: "controller")

        self.webView.loadFileURL(Bundle.main.url(forResource: "Main", withExtension: "html")!, allowingReadAccessTo: Bundle.main.resourceURL!)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.evaluateJavaScript("showCrashReports(\(CrashReporter.isEnabled))")

        SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: extensionBundleIdentifier) { (state, error) in
            guard let state = state, error == nil else {
                // Insert code to inform the user that something went wrong.
                return
            }

            // the app has no German localization, so pass the preferred system language
            let language = Locale.preferredLanguages.first ?? "en"

            DispatchQueue.main.async {
                webView.evaluateJavaScript("show(\(state.isEnabled), '\(language)')")
            }
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if let setting = message.body as? [String: Bool], let sendsCrashReports = setting["sendsCrashReports"] {
            UserDefaults.standard.set(sendsCrashReports, forKey: CrashReporter.enabledKey)
            return
        }

        if (message.body as! String != "open-preferences") {
            return;
        }

        SFSafariApplication.showPreferencesForExtension(withIdentifier: extensionBundleIdentifier) { error in
            DispatchQueue.main.async {
                NSApplication.shared.terminate(nil)
            }
        }
    }

}
