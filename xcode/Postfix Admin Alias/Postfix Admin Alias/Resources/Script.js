const strings = {
    en: {
        on: "Postfix Admin Alias’s extension is currently on. You can turn it off in the Extensions section of Safari Settings.",
        off: "Postfix Admin Alias’s extension is currently off. You can turn it on in the Extensions section of Safari Settings.",
        unknown: "You can turn on Postfix Admin Alias’s extension in the Extensions section of Safari Settings.",
        open: "Quit and Open Safari Settings…",
        crashReportsTitle: "Send crash reports",
        crashReportsDetail: "When the app crashes, the developer gets a report with technical details, like the place in the code, the app’s version and the device model.",
    },
    de: {
        on: "Die Erweiterung von Postfix Admin Alias ist aktiviert. Du kannst sie in den Safari-Einstellungen unter „Erweiterungen“ deaktivieren.",
        off: "Die Erweiterung von Postfix Admin Alias ist deaktiviert. Du kannst sie in den Safari-Einstellungen unter „Erweiterungen“ aktivieren.",
        unknown: "Du kannst die Erweiterung von Postfix Admin Alias in den Safari-Einstellungen unter „Erweiterungen“ aktivieren.",
        open: "Beenden und Safari-Einstellungen öffnen …",
        crashReportsTitle: "Absturzberichte senden",
        crashReportsDetail: "Stürzt die App ab, bekommt der Entwickler einen Bericht mit technischen Details, etwa der Stelle im Code, der App-Version und dem Gerätemodell.",
    },
};

function localize(language) {
    const text = strings[language.slice(0, 2)] ?? strings.en;

    document.documentElement.lang = language;
    document.getElementsByClassName('state-on')[0].innerText = text.on;
    document.getElementsByClassName('state-off')[0].innerText = text.off;
    document.getElementsByClassName('state-unknown')[0].innerText = text.unknown;
    document.getElementsByClassName('open-preferences')[0].innerText = text.open;
    document.getElementsByClassName('crash-reports-title')[0].innerText = text.crashReportsTitle;
    document.getElementsByClassName('crash-reports-detail')[0].innerText = text.crashReportsDetail;
}

// language is the user's preferred system language, passed by ViewController
function show(enabled, language) {
    localize(language);

    if (typeof enabled === "boolean") {
        document.body.classList.toggle(`state-on`, enabled);
        document.body.classList.toggle(`state-off`, !enabled);
    } else {
        document.body.classList.remove(`state-on`);
        document.body.classList.remove(`state-off`);
    }
}

function openPreferences() {
    webkit.messageHandlers.controller.postMessage("open-preferences");
}

localize(navigator.language);
document.querySelector("button.open-preferences").addEventListener("click", openPreferences);

const crashReports = document.querySelector(".crash-reports input");

// enabled is the stored setting, passed by ViewController
function showCrashReports(enabled) {
    crashReports.checked = enabled;
}

crashReports.addEventListener("change", () => {
    webkit.messageHandlers.controller.postMessage({ sendsCrashReports: crashReports.checked });
});
