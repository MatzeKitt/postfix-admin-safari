/**
 * Client for the Postfix Admin web interface.
 *
 * Postfix Admin has no API, so this client drives the regular admin forms:
 * it logs in via login.php and creates aliases via edit.php?table=alias.
 * CSRF tokens are single use and named differently across versions
 * ("token" in 3.x, "CSRF_Token" later), so every submission first fetches
 * the form and sends back all of its hidden fields.
 */

import { t } from './i18n.js';

export class PostfixAdminError extends Error {
	constructor( message, code ) {
		super( message );
		this.name = 'PostfixAdminError';
		this.code = code;
	}
}

/**
 * Normalize user input like "https://example.com/postfixadmin/login.php"
 * to the directory containing the Postfix Admin scripts.
 */
export function normalizeBaseUrl( input ) {
	let url;

	try {
		url = new URL( input.trim() );
	} catch {
		throw new PostfixAdminError( t( 'errorUrlInvalid' ), 'config' );
	}

	if ( ! [ 'http:', 'https:' ].includes( url.protocol ) ) {
		throw new PostfixAdminError( t( 'errorUrlProtocol' ), 'config' );
	}

	url.search = '';
	url.hash = '';
	url.pathname = url.pathname.replace( /[^/]*\.php$/, '' );

	if ( ! url.pathname.endsWith( '/' ) ) {
		url.pathname += '/';
	}

	return url.href;
}

function collapse( text ) {
	return text.replace( /\s+/g, ' ' ).trim();
}

function textList( nodes ) {
	return [ ...nodes ].map( ( node ) => collapse( node.textContent ) ).filter( Boolean );
}

function lines( value ) {
	return value.split( /[\r\n,]+/ ).map( ( line ) => line.trim() ).filter( Boolean );
}

export class PostfixAdminClient {
	/**
	 * @param {object} options
	 * @param {string} options.url Base URL of Postfix Admin
	 * @param {string} options.username Admin username
	 * @param {string} options.password Admin password
	 * @param {Function} [options.fetch] fetch implementation
	 * @param {Function} [options.parseHtml] function returning a Document for an HTML string
	 */
	constructor( { url, username, password, fetch, parseHtml } ) {
		this.baseUrl = normalizeBaseUrl( url );
		this.username = username;
		this.password = password;
		this.fetch = fetch ?? globalThis.fetch.bind( globalThis );
		this.parseHtml = parseHtml ?? ( ( html ) => new DOMParser().parseFromString( html, 'text/html' ) );
		this.loggedIn = false;
	}

	async request( path, body = null ) {
		let response;

		try {
			response = await this.fetch( new URL( path, this.baseUrl ).href, {
				method: body ? 'POST' : 'GET',
				body,
				credentials: 'include',
				cache: 'no-store',
				redirect: 'follow',
			} );
		} catch ( error ) {
			throw new PostfixAdminError( t( 'errorNetwork', this.baseUrl, error.message ), 'network' );
		}

		if ( ! response.ok ) {
			throw new PostfixAdminError( t( 'errorHttp', response.status ), 'http' );
		}

		const html = await response.text();

		return {
			url: new URL( response.url || path, this.baseUrl ),
			doc: this.parseHtml( html ),
		};
	}

	static isLoginPage( doc ) {
		return Boolean( doc.querySelector( 'input[name="fPassword"]' ) );
	}

	static hiddenFields( form ) {
		const params = new URLSearchParams();

		for ( const input of form.querySelectorAll( 'input[type="hidden"]' ) ) {
			if ( input.getAttribute( 'name' ) ) {
				params.append( input.getAttribute( 'name' ), input.getAttribute( 'value' ) ?? '' );
			}
		}

		return params;
	}

	static flashErrors( doc ) {
		return textList( doc.querySelectorAll( '.flash-error li, .alert-danger li' ) );
	}

	async login() {
		const { doc } = await this.request( 'login.php' );
		const form = doc.querySelector( 'input[name="fPassword"]' )?.closest( 'form' );

		if ( ! form ) {
			throw new PostfixAdminError( t( 'errorNoLoginForm', `${ this.baseUrl }login.php` ), 'unexpected' );
		}

		const params = PostfixAdminClient.hiddenFields( form );
		// keep the current language, otherwise Postfix Admin resets the language cookie
		const language = form.querySelector( 'select[name="lang"] option[selected]' );

		if ( language ) {
			params.set( 'lang', language.getAttribute( 'value' ) ?? '' );
		}

		params.set( 'fUsername', this.username );
		params.set( 'fPassword', this.password );

		const result = await this.request( 'login.php', params );

		if ( result.url.pathname.endsWith( 'login-mfa.php' ) ) {
			throw new PostfixAdminError( t( 'errorMfa' ), 'mfa' );
		}

		if ( PostfixAdminClient.isLoginPage( result.doc ) ) {
			const [ message ] = PostfixAdminClient.flashErrors( result.doc );

			throw new PostfixAdminError( message || t( 'errorLogin' ), 'login' );
		}

		this.loggedIn = true;
	}

	/**
	 * Fetch a page, logging in first.
	 *
	 * The session cookie is shared with Safari, so an existing session may
	 * belong to another account (e.g. before the credentials were changed).
	 * Therefore, each client logs in once with its own credentials and again
	 * only if the session expires.
	 */
	async page( path ) {
		if ( ! this.loggedIn ) {
			await this.login();
		}

		let result = await this.request( path );

		if ( PostfixAdminClient.isLoginPage( result.doc ) ) {
			await this.login();
			result = await this.request( path );
		}

		if ( PostfixAdminClient.isLoginPage( result.doc ) ) {
			throw new PostfixAdminError( t( 'errorLogin' ), 'login' );
		}

		return result;
	}

	async aliasForm() {
		const { doc } = await this.page( 'edit.php?table=alias' );
		const form = doc.querySelector( 'form[name="edit_alias"]' );

		if ( ! form?.querySelector( '[name="value[localpart]"]' ) ) {
			const [ message ] = PostfixAdminClient.flashErrors( doc );

			throw new PostfixAdminError( message || t( 'errorNoAliasForm' ), 'unexpected' );
		}

		return {
			form,
			domains: [ ...form.querySelectorAll( 'select[name="value[domain]"] option' ) ]
				.map( ( option ) => option.getAttribute( 'value' ) ?? collapse( option.textContent ) )
				.filter( Boolean ),
			defaultGoto: lines( form.querySelector( 'textarea[name="value[goto]"]' )?.textContent ?? '' ),
		};
	}

	/**
	 * Get the domains the admin may create aliases in.
	 */
	async domains() {
		return ( await this.aliasForm() ).domains;
	}

	/**
	 * Look up an existing alias.
	 *
	 * Opening the edit form of an address that doesn't exist redirects to the
	 * list view, which keeps this independent of the interface language.
	 *
	 * @return {Promise<{address: string, goto: string[]}|null>}
	 */
	async findAlias( address ) {
		const { doc } = await this.page( `edit.php?table=alias&edit=${ encodeURIComponent( address ) }` );
		const form = doc.querySelector( 'form[name="edit_alias"]' );

		if ( ! form || form.querySelector( '[name="value[localpart]"]' ) ) {
			return null;
		}

		return {
			address,
			goto: lines( form.querySelector( 'textarea[name="value[goto]"]' )?.textContent ?? '' ),
		};
	}

	/**
	 * Create an alias.
	 *
	 * @param {object} alias
	 * @param {string} alias.localpart
	 * @param {string} alias.domain
	 * @param {string[]} [alias.goto] Forwarding targets, defaults to the ones stored in Postfix Admin
	 * @param {string} [alias.description] Only used by Postfix Admin versions supporting descriptions
	 * @return {Promise<{address: string, goto: string[], warnings: string[]}>}
	 * @throws {PostfixAdminError} with code "exists" and the existing alias in `alias` if it already exists
	 */
	async createAlias( { localpart, domain, goto = [], description = '' } ) {
		const address = `${ localpart }@${ domain }`;
		const existing = await this.findAlias( address );

		if ( existing ) {
			const error = new PostfixAdminError( t( 'aliasExists', address ), 'exists' );

			error.alias = existing;

			throw error;
		}

		const { form, domains, defaultGoto } = await this.aliasForm();
		const targets = goto.length ? goto : defaultGoto;

		if ( ! domains.includes( domain ) ) {
			throw new PostfixAdminError( t( 'errorDomain', domain ), 'domain' );
		}

		if ( ! targets.length ) {
			throw new PostfixAdminError( t( 'errorNoTarget' ), 'config' );
		}

		const params = PostfixAdminClient.hiddenFields( form );

		params.set( 'value[localpart]', localpart );
		params.set( 'value[domain]', domain );
		// Postfix Admin only splits on CRLF, as sent by browsers for textareas
		params.set( 'value[goto]', targets.join( '\r\n' ) );

		if ( form.querySelector( 'input[name="value[active]"]' ) ) {
			params.set( 'value[active]', '1' );
		}

		if ( description && form.querySelector( '[name="value[description]"]' ) ) {
			params.set( 'value[description]', description );
		}

		params.set( 'submit', '' );

		let errors = [];
		let failure = new PostfixAdminError( t( 'errorNotCreated' ), 'create' );

		try {
			const { doc } = await this.request( 'edit.php?table=alias', params );

			errors = [
				// field errors in 4.x and 3.3 markup
				...textList( doc.querySelectorAll( 'form[name="edit_alias"] .text-danger, form[name="edit_alias"] .has-error .help-block' ) ),
				...PostfixAdminClient.flashErrors( doc ),
			];

			if ( errors.length ) {
				failure = new PostfixAdminError( errors.join( ' ' ), 'create' );
			}
		} catch ( error ) {
			failure = error;
		}

		// The page shown after saving differs between versions (list view in
		// 4.x, empty form in 3.3) and setups, so check whether the alias exists.
		const created = await this.findAlias( address ).catch( () => null );

		if ( ! created ) {
			throw failure;
		}

		// e.g. a failed post-creation script
		return { address, goto: created.goto, warnings: errors };
	}
}
