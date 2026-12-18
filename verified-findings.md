# DSM

2026-12-18T06:15:46+00:00 · NVD modified within 90 days

Candidate findings across Synology products. Verify installed packages and build. NVD can lag. Unknown scores can lower priority.

**Incomplete coverage**
- Partial replay on 18 December 2026. Four Synology advisories \(DSM rows\), selected CISA KEV entry and FIRST scores. No live NVD. Only positive KEV matches confirmed.
- NVD search cpe:2.3:o:synology:diskstation\_manager unavailable or invalid \(ConnectionError\)
- NVD details unavailable or invalid \(ConnectionError\)

| Priority | CVE | CVSS | EPSS | KEV | Ransomware | Published | NVD status |
|---|---|---|---|---|---|---|---|
| P0 | [CVE-2024-10441](https://nvd.nist.gov/vuln/detail/CVE-2024-10441) | 9.8 Synology | 3.09% | Yes 2026-11-18 | Known | ? | Unknown |
| P1 | [CVE-2026-120382](https://nvd.nist.gov/vuln/detail/CVE-2026-120382) | 9.8 Synology | 1.58% | ? | ? | ? | Unknown |
| P1 | [CVE-2026-76954](https://nvd.nist.gov/vuln/detail/CVE-2026-76954) | 9.8 Synology | 0.93% | ? | ? | ? | Unknown |
| P2 | [CVE-2026-123007](https://nvd.nist.gov/vuln/detail/CVE-2026-123007) | 8.1 Synology | 48.84% | ? | ? | ? | Unknown |
| P2 | [CVE-2026-85101](https://nvd.nist.gov/vuln/detail/CVE-2026-85101) | 8.6 Synology | 0.71% | ? | ? | ? | Unknown |
| P3 | [CVE-2024-50629](https://nvd.nist.gov/vuln/detail/CVE-2024-50629) | 5.3 Synology | 34.81% | ? | ? | ? | Unknown |
| P3 | [CVE-2024-10445](https://nvd.nist.gov/vuln/detail/CVE-2024-10445) | 4.3 Synology | 0.43% | ? | ? | ? | Unknown |

## Synology advisories and mitigations

### [Synology\_SA\_24\_20](https://www.synology.com/en-global/security/advisory/Synology_SA_24_20)
CVE-2024-10441, CVE-2024-50629, CVE-2024-10445

- **DSM 7.2.1 — 7.2.1-69057-6+ **
- DSM 7.2.2 — 7.2.2-72806-1+ 
- DSM 7.2 — 7.2-64570-4+ 
- DSM 7.1 — 7.1.1-42962-7+ 
- DSM 6.2 — 6.2.4-25556-8+ 
- Mitigation — None

### [Synology\_SA\_26\_21](https://www.synology.com/en-global/security/advisory/Synology_SA_26_21)
CVE-2026-120382

- **DSM 7.2.1 — 7.2.1-69057-14+ **
- DSM 7.4 — 7.4.1-90080-2+ 
- DSM 7.3 — 7.3.2-86009-6+ 
- DSM 7.2.2 — 7.2.2-72806-11+ 
- DSM 7.1 — 7.1.1-42962-10+ 
- DSM 6.2 — 6.2.4-25556-9+ 
- DSM Enterprise 1.0 — N/A
- Mitigation — Temporarily turn off OAuth Service.

### [Synology\_SA\_26\_20](https://www.synology.com/en-global/security/advisory/Synology_SA_26_20)
CVE-2026-123007

- **DSM 7.2.1 — 7.2.1-69057-14+ **
- DSM 7.4 — 7.4.1-90080-2+ 
- DSM 7.3 — 7.3.2-86009-6+ 
- DSM 7.2.2 — 7.2.2-72806-11+ 
- DSM 7.1 — 7.1.1-42962-10+ 
- DSM 6.2 — 6.2.4-25556-9+ 
- DSM Enterprise 1.0 — 1.0.1-101205-1 or 1.0.1-101795-1+ 
- Mitigation — Turn off HTTP/2 in Network → Connectivity.

### [Synology\_SA\_26\_19](https://www.synology.com/en-global/security/advisory/Synology_SA_26_19)
CVE-2026-76954, CVE-2026-85101

- **DSM 7.2 — 7.2.2-72806-10+ 7.2.1-69057-13+ **
- DSM 7.4 — 7.4.1-90080-1+ 
- DSM 7.3 — 7.3.2-86009-5+ 
- Mitigation — None
