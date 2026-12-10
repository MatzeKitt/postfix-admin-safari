// End-to-end test of extension/lib/postfixadmin.js against a PostfixAdmin
// instance prepared by tests/setup-postfixadmin.sh.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { PostfixAdminClient, PostfixAdminError } from '../extension/lib/postfixadmin.js';

const { DOMParser } = new JSDOM( '' ).window;
// deliberately with script name to test normalization
const BASE = process.env.PFA_URL ?? 'http://127.0.0.1:8089/login.php';

// fetch that keeps cookies and follows redirects manually, like a browser
function browserFetch() {
	const jar = new Map();

	return async function fetchWithCookies( url, options = {} ) {
		let current = url;
		let { method = 'GET', body } = options;

		for ( let i = 0; i < 10; i++ ) {
			const headers = {};

			if ( jar.size ) {
				headers.cookie = [ ...jar ].map( ( [ k, v ] ) => `${ k }=${ v }` ).join( '; ' );
			}

			if ( body instanceof URLSearchParams ) {
				headers[ 'content-type' ] = 'application/x-www-form-urlencoded';
			}

			const res = await fetch( current, { method, body, headers, redirect: 'manual' } );

			for ( const cookie of res.headers.getSetCookie() ) {
				const [ pair ] = cookie.split( ';' );
				const [ k, v ] = pair.split( '=' );
				jar.set( k.trim(), v );
			}

			if ( res.status >= 300 && res.status < 400 && res.headers.get( 'location' ) ) {
				current = new URL( res.headers.get( 'location' ), current ).href;
				method = 'GET';
				body = undefined;
				continue;
			}

			const text = await res.text();

			return { ok: res.ok, status: res.status, url: current, text: async () => text };
		}

		throw new Error( 'too many redirects' );
	};
}

const parseHtml = ( html ) => new DOMParser().parseFromString( html, 'text/html' );
const make = ( overrides = {} ) => new PostfixAdminClient( {
	url: BASE,
	username: 'admin@example.com',
	password: 'Secret-pass-123',
	fetch: browserFetch(),
	parseHtml,
	...overrides,
} );

const results = [];
async function test( name, fn ) {
	try {
		await fn();
		results.push( `ok   ${ name }` );
	} catch ( error ) {
		results.push( `FAIL ${ name }\n     ${ error.stack }` );
	}
}

const client = make();
const unique = `test${ Date.now() }`;

await test( 'base URL is normalized', () => assert.equal( client.baseUrl, new URL( './', BASE ).href ) );

await test( 'wrong password is reported', async () => {
	await assert.rejects( make( { password: 'nope' } ).domains(), ( error ) => {
		assert.ok( error instanceof PostfixAdminError );
		assert.equal( error.code, 'login' );
		assert.match( error.message, /not correct/ );
		return true;
	} );
} );

await test( 'domains are listed (logs in implicitly)', async () => {
	assert.deepEqual( ( await client.domains() ).sort(), [ 'example.com', 'example.org' ] );
} );

await test( 'existing alias is found with its targets', async () => {
	assert.deepEqual( await client.findAlias( 'existing@example.com' ), {
		address: 'existing@example.com',
		goto: [ 'someone@example.net' ],
	} );
} );

await test( 'missing alias returns null', async () => {
	assert.equal( await client.findAlias( `${ unique }@example.com` ), null );
} );

await test( 'no target and no stored default is rejected', async () => {
	await assert.rejects( client.createAlias( { localpart: unique, domain: 'example.com' } ), { code: 'config' } );
} );

await test( 'foreign domain is rejected', async () => {
	await assert.rejects( client.createAlias( { localpart: unique, domain: 'evil.test', goto: [ 'me@example.net' ] } ), { code: 'domain' } );
} );

await test( 'alias is created', async () => {
	const created = await client.createAlias( {
		localpart: unique,
		domain: 'example.com',
		goto: [ 'me@example.net', 'other@example.net' ],
		description: 'Created for www.amazon.co.uk',
	} );
	assert.equal( created.address, `${ unique }@example.com` );
	assert.deepEqual( created.warnings, [] );
	assert.deepEqual( ( await client.findAlias( created.address ) ).goto, [ 'me@example.net', 'other@example.net' ] );
} );

await test( 'alias counts as created even if the page after saving fails', async () => {
	const realFetch = browserFetch();
	const failing = make( {
		fetch: async ( url, options ) => {
			const response = await realFetch( url, options );

			// simulate a broken page after saving, e.g. an error page behind a proxy
			return options.method === 'POST' && response.url.includes( 'list-virtual.php' )
				? { ...response, ok: false, status: 502 }
				: response;
		},
	} );
	const created = await failing.createAlias( { localpart: `${ unique }c`, domain: 'example.com', goto: [ 'me@example.net' ] } );

	assert.equal( created.address, `${ unique }c@example.com` );
	assert.deepEqual( created.goto, [ 'me@example.net' ] );
} );

await test( 'alias counts as created if saving redirects to an empty form (3.3)', async () => {
	const realFetch = browserFetch();
	const legacy = make( {
		fetch: async ( url, options ) => {
			const response = await realFetch( url, options );

			return options.method === 'POST' && response.url.includes( 'list-virtual.php' )
				? realFetch( new URL( 'edit.php?table=alias', url ).href, { method: 'GET' } )
				: response;
		},
	} );
	const created = await legacy.createAlias( { localpart: `${ unique }d`, domain: 'example.com', goto: [ 'me@example.net' ] } );

	assert.equal( created.address, `${ unique }d@example.com` );
} );

await test( 'creating a duplicate fails with the existing alias', async () => {
	await assert.rejects(
		client.createAlias( { localpart: 'existing', domain: 'example.com', goto: [ 'me@example.net' ] } ),
		( error ) => {
			assert.equal( error.code, 'exists' );
			assert.deepEqual( error.alias, { address: 'existing@example.com', goto: [ 'someone@example.net' ] } );
			return true;
		}
	);
} );

await test( 'invalid target fails with the server message', async () => {
	await assert.rejects(
		client.createAlias( { localpart: `${ unique }b`, domain: 'example.com', goto: [ 'not-an-address' ] } ),
		( error ) => error.code === 'create' && error.message.length > 0 && ( console.log( '     message:', error.message ), true )
	);
} );

await test( 'domain admin sees only their domains', async () => {
	const domainAdmin = make( { username: 'domadmin@example.org', password: 'Domain-pass-123' } );

	assert.deepEqual( await domainAdmin.domains(), [ 'example.org' ] );
	assert.equal( ( await domainAdmin.createAlias( { localpart: unique, domain: 'example.org', goto: [ 'me@example.net' ] } ) ).address, `${ unique }@example.org` );
} );

await test( 'changed credentials replace the existing session', async () => {
	// both clients share the cookie jar, like the extension shares Safari's cookies
	const jar = browserFetch();

	assert.deepEqual( ( await make( { fetch: jar } ).domains() ).sort(), [ 'example.com', 'example.org' ] );
	assert.deepEqual( await make( { fetch: jar, username: 'domadmin@example.org', password: 'Domain-pass-123' } ).domains(), [ 'example.org' ] );
	await assert.rejects( make( { fetch: jar, password: 'wrong' } ).domains(), { code: 'login' } );
} );

await test( 'expired session triggers a new login', async () => {
	const fresh = make();
	await fresh.domains();
	// a new client with an empty cookie jar must log in again on its own
	assert.ok( ( await make().findAlias( 'existing@example.com' ) ) );
} );

console.log( results.join( '\n' ) );
process.exitCode = results.some( ( r ) => r.startsWith( 'FAIL' ) ) ? 1 : 0;
