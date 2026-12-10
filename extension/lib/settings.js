export const api = globalThis.browser ?? globalThis.chrome;

const DEFAULTS = {
	url: '',
	username: '',
	password: '',
	defaultDomain: '',
	forwardTo: [],
	// cached list of domains the admin may create aliases in
	domains: [],
};

export async function loadSettings() {
	const stored = await api.storage.local.get( Object.keys( DEFAULTS ) );

	return { ...DEFAULTS, ...stored };
}

export async function saveSettings( values ) {
	await api.storage.local.set( values );
}

export function isConfigured( settings ) {
	return Boolean( settings.url && settings.username && settings.password );
}

/**
 * Get the origin pattern used to request host access to Postfix Admin.
 */
export function originPattern( url ) {
	return `${ new URL( url ).origin }/*`;
}

export async function hasHostPermission( url ) {
	try {
		return await api.permissions.contains( { origins: [ originPattern( url ) ] } );
	} catch {
		// some Safari versions don't implement permissions.contains(), let the request decide
		return true;
	}
}
