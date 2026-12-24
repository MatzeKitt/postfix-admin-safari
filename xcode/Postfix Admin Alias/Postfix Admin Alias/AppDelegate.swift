//
//  AppDelegate.swift
//  Postfix Admin Alias
//
//  Created by Matthias Kittsteiner on 24.10.26.
//

import Cocoa
import Sparkle

@main
class AppDelegate: NSObject, NSApplicationDelegate {

    /// Sparkle's updater. The feed, the public key and the sandbox's installer service are set
    /// in Info.plist (`SUFeedURL`, `SUPublicEDKey`, `SUEnableInstallerLauncherService`).
    ///
    /// Not started in a debug build: it would offer the latest release to the build in
    /// DerivedData, and installing it would replace that build with the downloaded one.
    private let updaterController: SPUStandardUpdaterController = {
        #if DEBUG
        let starts = false
        #else
        let starts = true
        #endif
        return SPUStandardUpdaterController(startingUpdater: starts, updaterDelegate: nil, userDriverDelegate: nil)
    }()

    func applicationWillFinishLaunching(_ notification: Notification) {
        CrashReporter.start()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        addCheckForUpdatesMenuItem()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    /// Adds "Check for Updates…" below "About" in the app menu. Sparkle validates the item
    /// itself, so it's disabled while a check is already running.
    private func addCheckForUpdatesMenuItem() {
        guard let appMenu = NSApp.mainMenu?.items.first?.submenu else {
            return
        }

        let item = NSMenuItem(
            title: "Check for Updates…",
            action: #selector(SPUStandardUpdaterController.checkForUpdates(_:)),
            keyEquivalent: ""
        )
        item.target = updaterController
        appMenu.insertItem(item, at: min(1, appMenu.items.count))
    }

}
