# Survey QA Studio
Open https://abhay295003-ux.github.io/BR/ . Choose an XLSX questionnaire or use the sample. Click Run survey test to exercise the bundled smartphone survey. Download the reviewed report before closing the page.

## External surveys
Extract the Chrome runner linked on the website. Open chrome://extensions, enable Developer mode and load the folder containing manifest.json. Refresh the website. Enter an authorized HTTPS test link and click Run survey test. In the newly opened survey tab click the extension icon to grant access to that tab. Keep it active for screenshots. Use dedicated test links without incentives or production side effects.

## Architecture
```mermaid
flowchart TD
 A[Questionnaire upload] --> B[Question parser]
 B --> C{Survey location}
 C --> D[Practice survey in browser]
 C --> E[Chrome runner in survey tab]
 D --> F[Path log]
 E --> G[Screenshots and comparisons]
 G --> F
 F --> H[Reviewer decisions and HTML export]
```

The runner checks native controls and English Next or Continue navigation. It stops before named Submit buttons and the last matched question. Some platforms save answers at each step. It stops on origin changes, sensitive fields and unsupported navigation. Use synthetic data. Full CSS visibility analysis, multimodal or AI semantic matching, arbitrary routing expressions, embedded frames, assessor answer-key evaluation and a held-out independent run remain outside the verified implementation. Coverage reports distinguish visited from unverified questions. The practice report uses a text trace. Screenshots require the runner. Browser-native boundary checks do not establish server-side validation.