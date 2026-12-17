# Security policy

## Reporting a vulnerability

Please report security problems privately through GitHub: open the
repository's **Security** tab and choose **Report a vulnerability**. Do not open
a public issue.

Include what you found, how to reproduce it, and what an attacker could do with
it. You will get a reply as soon as a maintainer has looked at it, and credit in
the release notes if you would like.

## Scope

Easel runs entirely in the browser and, by default, stores data only in the
visitor's own browser. Issues that are especially relevant:

- cross-site scripting through imported files (PDF, PPTX, SVG) or design
  content;
- ways for a design or template to read data from another design or origin;
- problems in the service worker (`public/sw.js`).

## Supported versions

Only the latest release receives fixes.
