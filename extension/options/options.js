import { localizePage, t } from '../lib/i18n.js';
import { normalizeBaseUrl, PostfixAdminClient } from '../lib/postfixadmin.js';
import { api, loadSettings, originPattern, saveSettings } from '../lib/settings.js';

const form = document.getElementById( 'settings' );
const saveButton = document.getElementById( 'save' );
const status = document.getElementById( 'status' );
const domainList = document.getElementById( 'domain-list' );

function showStatus( state, message ) {
	status.hidden = false;
	status.dataset.state = state;
	status.querySelector( '.message' ).textContent = message;
}

/**
 * Mark the fields as unchanged after saving.
 *
 * Safari asks before closing a page with text typed into a form that wasn't
 * submitted. Values set by script don't count as typed, so set them again.
 */
function markSaved() {
	for ( const field of form.querySelectorAll( 'input, textarea' ) ) {
		const value = field.value;

		field.value = '';
		field.value = value;
	}
}

function renderDomains( domains ) {
	domainList.replaceChildren( ...domains.map( ( domain ) => new Option( domain ) ) );
}

/**
 * Ask for access to the Postfix Admin host.
 *
 * Must be called synchronously from the click handler, as Safari only shows
 * the permission prompt during a user gesture.
 */
function requestHostPermission( url ) {
	try {
		return api.permissions.request( { origins: [ originPattern( url ) ] } ).catch( () => true );
	} catch {
		// permissions.request() is unavailable, Safari asks on first access instead
		return Promise.resolve( true );
	}
}

async function onSubmit( event ) {
	event.preventDefault();

	let url;

	try {
		url = normalizeBaseUrl( form.url.value );
	} catch ( error ) {
		showStatus( 'error', error.message );

		return;
	}

	const permission = requestHostPermission( url );
	const values = {
		url,
		username: form.username.value.trim(),
		password: form.password.value,
		defaultDomain: form.defaultDomain.value.trim().toLowerCase(),
		forwardTo: form.forwardTo.value.split( /[\s,]+/ ).filter( Boolean ),
		domains: [],
	};

	form.url.value = url;
	form.forwardTo.value = values.forwardTo.join( '\n' );
	saveButton.disabled = true;
	showStatus( 'pending', t( 'connecting' ) );

	try {
		await saveSettings( values );
		markSaved();

		if ( ! await permission ) {
			showStatus( 'error', t( 'savedNoPermission', new URL( url ).host ) );

			return;
		}

		const domains = await new PostfixAdminClient( values ).domains();

		await saveSettings( { domains } );
		renderDomains( domains );

		if ( values.defaultDomain && ! domains.includes( values.defaultDomain ) ) {
			showStatus( 'warning', t( 'connectedDomainNotAllowed', values.defaultDomain, domains.join( ', ' ) ) );
		} else {
			showStatus( 'success', t( 'connected', values.username, domains.join( ', ' ) ) );
		}
	} catch ( error ) {
		showStatus( 'error', t( 'connectionFailed', error.message ) );
	} finally {
		saveButton.disabled = false;
	}
}

async function init() {
	localizePage();

	const settings = await loadSettings();

	form.url.value = settings.url;
	form.username.value = settings.username;
	form.password.value = settings.password;
	form.defaultDomain.value = settings.defaultDomain;
	form.forwardTo.value = settings.forwardTo.join( '\n' );
	renderDomains( settings.domains );
	form.addEventListener( 'submit', onSubmit );
}

init();
