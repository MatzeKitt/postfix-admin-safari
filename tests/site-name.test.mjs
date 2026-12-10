import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sanitizeLocalpart, siteName } from '../extension/lib/site-name.js';

test( 'uses the second-level domain label', () => {
	assert.equal( siteName( 'https://github.com/postfixadmin' ), 'github' );
	assert.equal( siteName( 'https://shop.example.com/cart' ), 'example' );
} );

test( 'respects two-label public suffixes', () => {
	assert.equal( siteName( 'https://www.amazon.co.uk/foo' ), 'amazon' );
	assert.equal( siteName( 'https://foo.bar.com.au' ), 'bar' );
} );

test( 'returns nothing for pages without a usable name', () => {
	assert.equal( siteName( 'https://192.168.1.1/' ), '' );
	assert.equal( siteName( 'http://[::1]:8080/' ), '' );
	assert.equal( siteName( 'about:blank' ), '' );
	assert.equal( siteName( 'safari-web-extension://abc/popup.html' ), '' );
	assert.equal( siteName( 'https://bücher.de/' ), '' );
	assert.equal( siteName( 'not a url' ), '' );
} );

test( 'keeps single-label hosts', () => {
	assert.equal( siteName( 'http://localhost:3000' ), 'localhost' );
} );

test( 'sanitizes local parts', () => {
	assert.equal( sanitizeLocalpart( '  Foo Bar!! ' ), 'foo-bar' );
	assert.equal( sanitizeLocalpart( 'news+shop.de' ), 'news+shop.de' );
} );
