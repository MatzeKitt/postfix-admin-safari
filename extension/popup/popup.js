import { localizePage, t } from '../lib/i18n.js';
import { PostfixAdminClient } from '../lib/postfixadmin.js';
import { api, hasHostPermission, isConfigured, loadSettings, saveSettings } from '../lib/settings.js';
import { sanitizeLocalpart, siteName } from '../lib/site-name.js';

const form = document.getElementById( 'alias-form' );
const localpartInput = document.getElementById( 'localpart' );
const domainSelect = document.getElementById( 'domain' );
const forwardToInput = document.getElementById( 'forward-to' );
const submitButton = document.getElementById( 'submit' );
const status = document.getElementById( 'status' );
const copyButton = document.getElementById( 'copy' );

let settings;
let client;
let siteHost = '';
let lastAddress = '';

function showStatus( state, message, details = [] ) {
	status.hidden = false;
	status.dataset.state = state;
	status.querySelector( '.message' ).textContent = message;
	status.querySelector( '.details' ).replaceChildren( ...details.map( ( detail ) => {
		const item = document.createElement( 'li' );
		item.textContent = detail;

		return item;
	} ) );
	copyButton.hidden = ! lastAddress;
}

function renderDomains( domains ) {
	const list = domains.length ? domains : [ settings.defaultDomain ].filter( Boolean );
	const selected = list.includes( settings.defaultDomain ) ? settings.defaultDomain : list[ 0 ];

	domainSelect.replaceChildren( ...list.map( ( domain ) => new Option( domain, domain, false, domain === selected ) ) );
}

async function refreshDomains() {
	domainSelect.disabled = true;
	domainSelect.replaceChildren( new Option( t( 'loading' ), '' ) );

	try {
		settings.domains = await client.domains();
		await saveSettings( { domains: settings.domains } );
	} catch ( error ) {
		showStatus( 'error', error.message );
	} finally {
		renderDomains( settings.domains );
		domainSelect.disabled = false;
	}
}

/**
 * Copy the address once the operation finished.
 *
 * Safari only allows writing to the clipboard during a user gesture, so the
 * write has to start synchronously and wait for the address as a promise.
 *
 * @return {Promise<boolean>} whether the address was copied
 */
function copyWhenReady( addressPromise ) {
	const text = addressPromise.then( ( address ) => {
		if ( ! address ) {
			throw new Error( 'Nothing to copy.' );
		}

		return address;
	} );

	try {
		if ( globalThis.ClipboardItem && navigator.clipboard?.write ) {
			const item = new ClipboardItem( {
				'text/plain': text.then( ( address ) => new Blob( [ address ], { type: 'text/plain' } ) ),
			} );

			return navigator.clipboard.write( [ item ] ).then( () => true, () => false );
		}
	} catch {
		// fall back to writeText() below
	}

	return text.then( ( address ) => navigator.clipboard.writeText( address ) ).then( () => true, () => false );
}

function describeTargets( targets ) {
	return targets.length ? t( 'forwardsTo', targets.join( ', ' ) ) : t( 'noTargets' );
}

function describeExisting( { address, goto }, forwardTo ) {
	const details = [ describeTargets( goto ) ];
	const known = goto.map( ( target ) => target.toLowerCase() );
	const missing = forwardTo.filter( ( target ) => ! known.includes( target.toLowerCase() ) );

	if ( missing.length ) {
		details.push( t( 'missingTargets', missing.join( ', ' ) ) );
	}

	return { state: 'warning', message: t( 'aliasExists', address ), details, address };
}

async function createOrFind( localpart, domain, forwardTo ) {
	let created;

	try {
		created = await client.createAlias( {
			localpart,
			domain,
			goto: forwardTo,
			description: siteHost ? t( 'createdFor', siteHost ) : '',
		} );
	} catch ( error ) {
		if ( error.code === 'exists' ) {
			return describeExisting( error.alias, forwardTo );
		}

		throw error;
	}

	return {
		state: created.warnings.length ? 'warning' : 'success',
		message: t( 'aliasCreated', created.address ),
		details: [ describeTargets( created.goto ), ...created.warnings ],
		address: created.address,
	};
}

async function onSubmit( event ) {
	event.preventDefault();

	const localpart = sanitizeLocalpart( localpartInput.value );
	const domain = domainSelect.value;
	const forwardTo = forwardToInput.value.split( /[\s,;]+/ ).filter( Boolean );

	if ( ! localpart || ! domain ) {
		return;
	}

	localpartInput.value = localpart;
	lastAddress = '';

	const operation = createOrFind( localpart, domain, forwardTo ).catch( ( error ) => ( {
		state: 'error',
		message: error.message,
		details: [],
		address: '',
	} ) );
	const copied = copyWhenReady( operation.then( ( result ) => result.address ) );

	submitButton.disabled = true;
	showStatus( 'pending', t( 'creating', `${ localpart }@${ domain }` ) );

	const result = await operation;

	lastAddress = result.address;

	if ( await copied ) {
		result.details.push( t( 'copied' ) );
	}

	showStatus( result.state, result.message, result.details );
	submitButton.disabled = false;
}

async function prefillLocalpart() {
	try {
		const [ tab ] = await api.tabs.query( { active: true, currentWindow: true } );

		if ( tab?.url ) {
			localpartInput.value = siteName( tab.url );
			siteHost = new URL( tab.url ).hostname;
		}
	} catch {
		// no access to the tab, the user has to type the name
	}

	localpartInput.focus();
	localpartInput.select();
}

async function init() {
	localizePage();

	for ( const button of document.querySelectorAll( '[data-open-settings]' ) ) {
		// runtime.openOptionsPage() leaves an empty tab in Safari if the popup
		// closes too early, so open the page explicitly and wait for it
		button.addEventListener( 'click', async () => {
			await api.tabs.create( { url: api.runtime.getURL( 'options/options.html' ) } );
			window.close();
		} );
	}

	copyButton.addEventListener( 'click', () => navigator.clipboard.writeText( lastAddress ) );
	form.addEventListener( 'submit', onSubmit );

	settings = await loadSettings();

	if ( ! isConfigured( settings ) ) {
		document.getElementById( 'setup' ).hidden = false;

		return;
	}

	try {
		client = new PostfixAdminClient( settings );
	} catch ( error ) {
		showStatus( 'error', error.message );

		return;
	}

	form.hidden = false;
	document.querySelector( 'footer' ).hidden = false;
	forwardToInput.value = settings.forwardTo.join( ', ' );
	renderDomains( settings.domains );
	await prefillLocalpart();

	if ( ! await hasHostPermission( settings.url ) ) {
		showStatus( 'error', t( 'noHostPermission' ) );

		return;
	}

	if ( ! settings.domains.length ) {
		await refreshDomains();
	}
}

init();
