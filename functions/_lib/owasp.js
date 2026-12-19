// Maps Cloudflare Radar L7 managed-rule categories to OWASP Top 10 (2021)
// and gives a plain-English explanation for the dashboard UI.

export const ATTACK_TYPE_INFO = {
  'SQLi': {
    owasp: 'A03:2021 – Injection',
    explanation: 'SQL injection pushes malicious SQL through inputs to read or alter the database. Stopped with parameterised queries and strict input validation.'
  },
  'XSS': {
    owasp: 'A03:2021 – Injection',
    explanation: 'Cross-site scripting injects JavaScript that runs in other users\' browsers. Stopped with output encoding and a strict Content-Security-Policy.'
  },
  'Command Injection': {
    owasp: 'A03:2021 – Injection',
    explanation: 'Attacker input ends up in an operating-system command. Stopped by avoiding shell calls and using safe APIs with validated arguments.'
  },
  'File Inclusion': {
    owasp: 'A01:2021 – Broken Access Control',
    explanation: 'Local/remote file inclusion tricks the app into loading a file it should not, leaking source or running attacker code. Stopped with allow-lists and path confinement.'
  },
  'Directory Traversal': {
    owasp: 'A01:2021 – Broken Access Control',
    explanation: 'Sequences like ../ escape an intended directory to read arbitrary files. Stopped by canonicalising paths and confining them to a base directory.'
  },
  'Broken Authentication': {
    owasp: 'A07:2021 – Identification and Authentication Failures',
    explanation: 'Attacks on login, session tokens or credentials to take over accounts. Stopped with MFA, secure session handling and rate limiting.'
  },
  'HTTP Anomaly': {
    owasp: 'A05:2021 – Security Misconfiguration',
    explanation: 'Malformed or protocol-violating HTTP requests, such as request smuggling or oversized headers, that try to bypass defences. Stopped by strict parsing and header limits.'
  },
  'Vulnerability scanner': {
    owasp: 'A09:2021 – Security Logging and Monitoring Failures',
    explanation: 'Automated probing for known weaknesses. Not a vulnerability itself, but a signal that logging and monitoring should detect it.'
  },
  'Software Specific': {
    owasp: 'A06:2021 – Vulnerable and Outdated Components',
    explanation: 'Exploits aimed at known CVEs in specific software or frameworks. Stopped by patching and tracking dependencies.'
  },
  'other': {
    owasp: 'Uncategorised',
    explanation: 'Attack traffic that did not match a named managed-rule category.'
  }
};

export function enrichType(name) {
  return ATTACK_TYPE_INFO[name] || {
    owasp: 'Uncategorised',
    explanation: 'No description is available for this attack category.'
  };
}
