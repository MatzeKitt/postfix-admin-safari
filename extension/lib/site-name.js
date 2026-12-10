/**
 * Public suffixes consisting of two labels. Not the complete public suffix
 * list, but it covers the ones commonly seen in the wild.
 */
const MULTI_LABEL_SUFFIXES = new Set( [
	'ac.at', 'co.at', 'gv.at', 'or.at',
	'com.au', 'net.au', 'org.au', 'edu.au', 'gov.au',
	'com.br', 'net.br', 'org.br',
	'com.cn', 'net.cn', 'org.cn',
	'co.id', 'co.il', 'co.in', 'net.in', 'org.in',
	'co.jp', 'ne.jp', 'or.jp', 'ac.jp',
	'co.kr', 'or.kr',
	'com.ar', 'com.co', 'com.hk', 'com.mx', 'com.my', 'com.ph', 'com.pl',
	'com.sg', 'com.tr', 'com.tw', 'com.ua', 'com.vn',
	'co.nz', 'net.nz', 'org.nz',
	'co.uk', 'org.uk', 'me.uk', 'ltd.uk', 'plc.uk', 'ac.uk', 'gov.uk', 'net.uk',
	'co.za', 'org.za',
] );

/**
 * Get the second-level domain label of a URL, e.g. "amazon" for
 * https://www.amazon.co.uk/foo.
 */
export function siteName( url ) {
	let hostname;

	try {
		const parsed = new URL( url );

		if ( ! [ 'http:', 'https:' ].includes( parsed.protocol ) ) {
			return '';
		}

		hostname = parsed.hostname.toLowerCase().replace( /\.$/, '' );
	} catch {
		return '';
	}

	// IPv4 and IPv6 addresses have no meaningful name
	if ( /^[\d.]+$/.test( hostname ) || hostname.includes( ':' ) || hostname.startsWith( '[' ) ) {
		return '';
	}

	const labels = hostname.split( '.' );

	if ( labels.length < 2 ) {
		return sanitizeLocalpart( hostname );
	}

	const lastTwo = labels.slice( -2 ).join( '.' );
	const index = MULTI_LABEL_SUFFIXES.has( lastTwo ) && labels.length >= 3 ? labels.length - 3 : labels.length - 2;

	// punycode of internationalized domains makes no readable name
	if ( labels[ index ].startsWith( 'xn--' ) ) {
		return '';
	}

	return sanitizeLocalpart( labels[ index ] );
}

/**
 * Reduce a string to characters that are safe in the local part of an address.
 */
export function sanitizeLocalpart( value ) {
	return value
		.trim()
		.toLowerCase()
		.replace( /[^a-z0-9._+-]+/g, '-' )
		.replace( /^[.-]+|[.-]+$/g, '' );
}
