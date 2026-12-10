const i18n = globalThis.browser?.i18n ?? globalThis.chrome?.i18n;

/**
 * Get a translated message from _locales. Outside of the extension, e.g. in
 * tests, the key is returned.
 */
export function t( key, ...substitutions ) {
	return i18n?.getMessage( key, substitutions.map( String ) ) || key;
}

/**
 * Translate elements with a data-i18n (text) or data-i18n-placeholder attribute.
 */
export function localizePage() {
	document.documentElement.lang = t( '@@ui_locale' ).replace( '_', '-' );

	for ( const element of document.querySelectorAll( '[data-i18n]' ) ) {
		element.textContent = t( element.dataset.i18n );
	}

	for ( const element of document.querySelectorAll( '[data-i18n-placeholder]' ) ) {
		element.placeholder = t( element.dataset.i18nPlaceholder );
	}
}
