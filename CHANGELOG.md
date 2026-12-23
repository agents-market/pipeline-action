# Changelog — `@agentsmarket/pipeline-action`

## [0.6.62](https://github.com/agents-market/main/compare/pipeline-action-v0.6.61...pipeline-action-v0.6.62) (2026-12-23)


### Bug Fixes

* **pipeline-action:** escape lone CR, list every shell stage, drop fileless SARIF findings ([#965](https://github.com/agents-market/main/issues/965)-[#967](https://github.com/agents-market/main/issues/967)) ([c939ba5](https://github.com/agents-market/main/commit/c939ba5bc6edb586ee7e22c2ee9606215995dea8))

## [0.6.61](https://github.com/agents-market/main/compare/pipeline-action-v0.6.60...pipeline-action-v0.6.61) (2026-12-23)


### Bug Fixes

* **pipeline-action:** classify status-punctuated 429/5xx messages and paginate review lookup ([#959](https://github.com/agents-market/main/issues/959)-[#961](https://github.com/agents-market/main/issues/961)) ([f3f3490](https://github.com/agents-market/main/commit/f3f3490572b8e0e873fd033e073b6eee05f3e67d))

## [0.6.60](https://github.com/agents-market/main/compare/pipeline-action-v0.6.59...pipeline-action-v0.6.60) (2026-12-23)


### Bug Fixes

* **pipeline-action:** harden 429 classification and map prices by owning provider ([#953](https://github.com/agents-market/main/issues/953)-[#955](https://github.com/agents-market/main/issues/955)) ([9bf50ab](https://github.com/agents-market/main/commit/9bf50abf50a73125bd867008daf1593eb97281d4))

## [0.6.59](https://github.com/agents-market/main/compare/pipeline-action-v0.6.58...pipeline-action-v0.6.59) (2026-12-23)


### Bug Fixes

* **pipeline-action:** export both fallback counts, surface modelled estimate and name stage-rate output ([#947](https://github.com/agents-market/main/issues/947)-[#949](https://github.com/agents-market/main/issues/949)) ([3749d38](https://github.com/agents-market/main/commit/3749d384cd7ec929e3d13c33680c22124065eb8e))

## [0.6.58](https://github.com/agents-market/main/compare/pipeline-action-v0.6.57...pipeline-action-v0.6.58) (2026-12-23)


### Bug Fixes

* **pipeline-action:** keep modelled fallback estimate out of priced total and flag unresolved calls ([#941](https://github.com/agents-market/main/issues/941)-[#943](https://github.com/agents-market/main/issues/943)) ([7e862ac](https://github.com/agents-market/main/commit/7e862accb67c6afe81cef7b09f287ca37555c4dd))

## [0.6.57](https://github.com/agents-market/main/compare/pipeline-action-v0.6.56...pipeline-action-v0.6.57) (2026-12-23)


### Bug Fixes

* **pipeline-action:** separate fallback estimates and drop cross-model rates ([#929](https://github.com/agents-market/main/issues/929)-[#931](https://github.com/agents-market/main/issues/931)) ([#938](https://github.com/agents-market/main/issues/938)) ([8faf26f](https://github.com/agents-market/main/commit/8faf26fb7b2a5a2c9f9ce47bc1555183a84e0e97))

## [0.6.56](https://github.com/agents-market/main/compare/pipeline-action-v0.6.55...pipeline-action-v0.6.56) (2026-12-21)


### Bug Fixes

* **pipeline-action:** restore fallback estimates and retry the fallback price view ([#923](https://github.com/agents-market/main/issues/923)-[#925](https://github.com/agents-market/main/issues/925)) ([#927](https://github.com/agents-market/main/issues/927)) ([ce2e87e](https://github.com/agents-market/main/commit/ce2e87eab16e5639e34cf438e44e2540fa667528))

## [0.6.55](https://github.com/agents-market/main/compare/pipeline-action-v0.6.54...pipeline-action-v0.6.55) (2026-12-20)


### Bug Fixes

* **pipeline-action:** estimate named fallback stages at their declared model ([#918](https://github.com/agents-market/main/issues/918)-[#920](https://github.com/agents-market/main/issues/920)) ([#921](https://github.com/agents-market/main/issues/921)) ([e5f5d54](https://github.com/agents-market/main/commit/e5f5d54d563433054b0305915c3b900c0d592fc5))

## [0.6.54](https://github.com/agents-market/main/compare/pipeline-action-v0.6.53...pipeline-action-v0.6.54) (2026-12-19)


### Bug Fixes

* **pipeline-action:** include primary models in fallback view model list ([#913](https://github.com/agents-market/main/issues/913)) ([#915](https://github.com/agents-market/main/issues/915)) ([499ac99](https://github.com/agents-market/main/commit/499ac9914c81b28c01bc0df45d3be627444237eb))

## [0.6.53](https://github.com/agents-market/main/compare/pipeline-action-v0.6.52...pipeline-action-v0.6.53) (2026-12-19)


### Bug Fixes

* **pipeline-action:** accept inherited model on fallback view, guard entry and resolve post-review paths from workspace ([#907](https://github.com/agents-market/main/issues/907)-[#909](https://github.com/agents-market/main/issues/909)) ([#911](https://github.com/agents-market/main/issues/911)) ([0075a2a](https://github.com/agents-market/main/commit/0075a2acc16be09f96d13d84a9c6820f2b39efe3))

## [0.6.52](https://github.com/agents-market/main/compare/pipeline-action-v0.6.51...pipeline-action-v0.6.52) (2026-12-19)


### Bug Fixes

* **pipeline-action:** validate inputs, resolve workspace paths and tighten 5xx classification ([#902](https://github.com/agents-market/main/issues/902)-[#904](https://github.com/agents-market/main/issues/904)) ([#905](https://github.com/agents-market/main/issues/905)) ([eeec7ce](https://github.com/agents-market/main/commit/eeec7ce32791ac276a7c63af7794ca35973d704e))

## [0.6.51](https://github.com/agents-market/main/compare/pipeline-action-v0.6.50...pipeline-action-v0.6.51) (2026-12-17)


### Bug Fixes

* **pipeline-action:** filter *_CRED secrets and carry parsed env into gates and hints ([#894](https://github.com/agents-market/main/issues/894)-[#896](https://github.com/agents-market/main/issues/896)) ([#898](https://github.com/agents-market/main/issues/898)) ([dd2c8c9](https://github.com/agents-market/main/commit/dd2c8c9a65bf2a557a111729237f7a54afcd6b8a))

## [0.6.50](https://github.com/agents-market/main/compare/pipeline-action-v0.6.49...pipeline-action-v0.6.50) (2026-12-17)


### Bug Fixes

* **pipeline-action:** gate shell-backed tool skills and read gates from parsed env ([#888](https://github.com/agents-market/main/issues/888)-[#890](https://github.com/agents-market/main/issues/890)) ([#892](https://github.com/agents-market/main/issues/892)) ([26bf272](https://github.com/agents-market/main/commit/26bf272a26102b128b199b404ac1039785dcdc5c))

## [0.6.49](https://github.com/agents-market/main/compare/pipeline-action-v0.6.48...pipeline-action-v0.6.49) (2026-12-17)


### Bug Fixes

* **pipeline-action:** carry fallback key and parsed env through inputs and params ([#882](https://github.com/agents-market/main/issues/882)-[#884](https://github.com/agents-market/main/issues/884)) ([#886](https://github.com/agents-market/main/issues/886)) ([908268d](https://github.com/agents-market/main/commit/908268d21d3b44af502b489cbb0c7865f74542e9))

## [0.6.48](https://github.com/agents-market/main/compare/pipeline-action-v0.6.47...pipeline-action-v0.6.48) (2026-12-17)


### Bug Fixes

* **pipeline-action:** default primary model per provider and guard structured locations ([#876](https://github.com/agents-market/main/issues/876)-[#878](https://github.com/agents-market/main/issues/878)) ([#880](https://github.com/agents-market/main/issues/880)) ([692db19](https://github.com/agents-market/main/commit/692db191141ca4172463464fdf35e3e78d9d2b5e))

## [0.6.47](https://github.com/agents-market/main/compare/pipeline-action-v0.6.46...pipeline-action-v0.6.47) (2026-12-17)


### Bug Fixes

* **pipeline-action:** take OpenRouter key from parsed inputs, accept custom webhook format ([#871](https://github.com/agents-market/main/issues/871)–[#873](https://github.com/agents-market/main/issues/873)) ([#874](https://github.com/agents-market/main/issues/874)) ([7a4ad0b](https://github.com/agents-market/main/commit/7a4ad0bd578dd56a9bcc36983b75bf98ad7da5a7))

## [0.6.46](https://github.com/agents-market/main/compare/pipeline-action-v0.6.45...pipeline-action-v0.6.46) (2026-12-17)


### Bug Fixes

* **pipeline-action:** price billed fallback model first, normalize location path, report both notice parts ([#865](https://github.com/agents-market/main/issues/865), [#866](https://github.com/agents-market/main/issues/866), [#867](https://github.com/agents-market/main/issues/867)) ([#868](https://github.com/agents-market/main/issues/868)) ([7792912](https://github.com/agents-market/main/commit/7792912c144a7fe8f468bc7e59291f9d1304d57a))

## [0.6.45](https://github.com/agents-market/main/compare/pipeline-action-v0.6.44...pipeline-action-v0.6.45) (2026-12-17)


### Bug Fixes

* **pipeline-action:** price stage estimate via fallback view, name estimate rate, scope location line ([#859](https://github.com/agents-market/main/issues/859), [#860](https://github.com/agents-market/main/issues/860), [#861](https://github.com/agents-market/main/issues/861)) ([#862](https://github.com/agents-market/main/issues/862)) ([6b19ca5](https://github.com/agents-market/main/commit/6b19ca5d07f2c500a5d7eac3a3ceb82742075787))

## [0.6.44](https://github.com/agents-market/main/compare/pipeline-action-v0.6.43...pipeline-action-v0.6.44) (2026-12-16)


### Bug Fixes

* **pipeline-action:** encode SARIF URIs, keep location line, price named fallback stage ([#853](https://github.com/agents-market/main/issues/853), [#854](https://github.com/agents-market/main/issues/854), [#855](https://github.com/agents-market/main/issues/855)) ([#856](https://github.com/agents-market/main/issues/856)) ([7a4ba08](https://github.com/agents-market/main/commit/7a4ba08ee9c5887bdbb872667f42d7f9ad4d589d))

## [0.6.43](https://github.com/agents-market/main/compare/pipeline-action-v0.6.42...pipeline-action-v0.6.43) (2026-12-16)


### Bug Fixes

* **pipeline-action:** report unresolved fallback estimates as unpriceable ([#846](https://github.com/agents-market/main/issues/846) [#847](https://github.com/agents-market/main/issues/847) [#848](https://github.com/agents-market/main/issues/848)) ([#850](https://github.com/agents-market/main/issues/850)) ([570e88d](https://github.com/agents-market/main/commit/570e88dcde1f27bcf83bad6c937484f103e8ab53))

## [0.6.42](https://github.com/agents-market/main/compare/pipeline-action-v0.6.41...pipeline-action-v0.6.42) (2026-12-16)


### Bug Fixes

* **pipeline-action:** floor unresolved fallback estimates per call ([#843](https://github.com/agents-market/main/issues/843)) ([2ec7faa](https://github.com/agents-market/main/commit/2ec7faaa081f6f43659eef2ff7b7be8ea7ed7d7c))

## [0.6.41](https://github.com/agents-market/main/compare/pipeline-action-v0.6.40...pipeline-action-v0.6.41) (2026-12-16)


### Bug Fixes

* **pipeline-action:** floor unresolved fallback estimate and pin estimate model ([#836](https://github.com/agents-market/main/issues/836)) ([31b3faa](https://github.com/agents-market/main/commit/31b3faaf0a5c6082e9ba4ad20ee9f5464810dc3f))

## [0.6.40](https://github.com/agents-market/main/compare/pipeline-action-v0.6.39...pipeline-action-v0.6.40) (2026-12-16)


### Bug Fixes

* **pipeline-action:** keep provider_used from last call and split fallback estimates ([#830](https://github.com/agents-market/main/issues/830)) ([115129d](https://github.com/agents-market/main/commit/115129da7746525905b613bb7c6b6517ef96a222))

## [0.6.39](https://github.com/agents-market/main/compare/pipeline-action-v0.6.38...pipeline-action-v0.6.39) (2026-12-16)


### Bug Fixes

* **pipeline-action:** share pricing catalogue and price unpriced fallbacks ([#824](https://github.com/agents-market/main/issues/824)) ([c670a39](https://github.com/agents-market/main/commit/c670a394d0f993e2028f855409b202d62bb59ccf))

## [0.6.38](https://github.com/agents-market/main/compare/pipeline-action-v0.6.37...pipeline-action-v0.6.38) (2026-12-16)


### Bug Fixes

* **pipeline-action:** truthful no-key fallback, keep named 422 locations as extra field, test both branches ([#814](https://github.com/agents-market/main/issues/814), [#815](https://github.com/agents-market/main/issues/815), [#816](https://github.com/agents-market/main/issues/816)) ([#818](https://github.com/agents-market/main/issues/818)) ([697ac3f](https://github.com/agents-market/main/commit/697ac3fe0f7cd4c6016bf4ce38295b4ce047bed2))

## [0.6.37](https://github.com/agents-market/main/compare/pipeline-action-v0.6.36...pipeline-action-v0.6.37) (2026-12-16)


### Bug Fixes

* **pipeline-action:** name present provider keys in no-credentials error, always report full 422 batch ([#808](https://github.com/agents-market/main/issues/808), [#809](https://github.com/agents-market/main/issues/809), [#810](https://github.com/agents-market/main/issues/810)) ([#811](https://github.com/agents-market/main/issues/811)) ([ee7c134](https://github.com/agents-market/main/commit/ee7c134c542104c5c71f472406238b40c33ec3ef))

## [0.6.36](https://github.com/agents-market/main/compare/pipeline-action-v0.6.35...pipeline-action-v0.6.36) (2026-12-16)


### Bug Fixes

* **action:** use parsed provider key and narrow rejected comment report ([#802](https://github.com/agents-market/main/issues/802) [#803](https://github.com/agents-market/main/issues/803) [#804](https://github.com/agents-market/main/issues/804)) ([#805](https://github.com/agents-market/main/issues/805)) ([b93a296](https://github.com/agents-market/main/commit/b93a296c8fa2a4e7145ddfcfacd24d655f645630))

## [0.6.35](https://github.com/agents-market/main/compare/pipeline-action-v0.6.34...pipeline-action-v0.6.35) (2026-12-16)


### Bug Fixes

* **action:** report rejected inline comments, label server runs marketplace, share execution mode ([#798](https://github.com/agents-market/main/issues/798)) ([c8330ff](https://github.com/agents-market/main/commit/c8330ff99a41ebb03826d7bd76ebe401ddf785bf))

## [0.6.34](https://github.com/agents-market/main/compare/pipeline-action-v0.6.33...pipeline-action-v0.6.34) (2026-12-16)


### Bug Fixes

* **action:** normalize inline comment paths and report filter drops ([#792](https://github.com/agents-market/main/issues/792)) ([5c590dc](https://github.com/agents-market/main/commit/5c590dcb9fef565bbcf174026a75ef603d2c4263))

## [0.6.33](https://github.com/agents-market/main/compare/pipeline-action-v0.6.32...pipeline-action-v0.6.33) (2026-12-16)


### Bug Fixes

* **action:** parse location ranges/notes, filter missing inline paths, dedupe provenance ids ([#786](https://github.com/agents-market/main/issues/786)) ([25b5b36](https://github.com/agents-market/main/commit/25b5b36226a68d4eb923c509a25ef18e8c7fae6a))

## [0.6.32](https://github.com/agents-market/main/compare/pipeline-action-v0.6.31...pipeline-action-v0.6.32) (2026-12-15)


### Bug Fixes

* **action:** split location line suffix, dedupe dropped count, cover partial provenance outputs ([#780](https://github.com/agents-market/main/issues/780)) ([53e4cfe](https://github.com/agents-market/main/commit/53e4cfec28603ff1902f5521a878a2f30873da73))

## [0.6.31](https://github.com/agents-market/main/compare/pipeline-action-v0.6.30...pipeline-action-v0.6.31) (2026-12-15)


### Bug Fixes

* **action:** drop dead update fallback, document timing provenance, separate unnamed provenance ([#774](https://github.com/agents-market/main/issues/774)) ([b797127](https://github.com/agents-market/main/commit/b797127c573bdc8a25f7d0c1daba4438ddaf1ba0))

## [0.6.30](https://github.com/agents-market/main/compare/pipeline-action-v0.6.29...pipeline-action-v0.6.30) (2026-12-15)


### Bug Fixes

* **action:** validate update anchor SHA, count outputs without provenance, skip unnamed stages ([#768](https://github.com/agents-market/main/issues/768)) ([24d279c](https://github.com/agents-market/main/commit/24d279c2a3d82c82ee9e8a8bb1b1cfaf30403388))

## [0.6.29](https://github.com/agents-market/main/compare/pipeline-action-v0.6.28...pipeline-action-v0.6.29) (2026-12-15)


### Bug Fixes

* **action:** keep provenance authoritative and validate SHA only on create ([#762](https://github.com/agents-market/main/issues/762)) ([8b51bb9](https://github.com/agents-market/main/commit/8b51bb96fc4ef1ba41c0f4a38f79a27e3117721d))

## [0.6.28](https://github.com/agents-market/main/compare/pipeline-action-v0.6.27...pipeline-action-v0.6.28) (2026-12-15)


### Bug Fixes

* **action:** validate review SHA, fall back without provenance, index-safe redaction ([#758](https://github.com/agents-market/main/issues/758)) ([f5a4a72](https://github.com/agents-market/main/commit/f5a4a728d2df8d22a7abb851ac58b063e82cea10))

## [0.6.27](https://github.com/agents-market/main/compare/pipeline-action-v0.6.26...pipeline-action-v0.6.27) (2026-12-15)


### Bug Fixes

* **action:** expand the spec once against the filtered env and redact inputs ([#753](https://github.com/agents-market/main/issues/753)) ([125b58f](https://github.com/agents-market/main/commit/125b58f4f2fab3371c6bb71d06f60c82795beb67))

## [0.6.26](https://github.com/agents-market/main/compare/pipeline-action-v0.6.25...pipeline-action-v0.6.26) (2026-12-15)


### Bug Fixes

* **action:** skill model pricing, pinned CLI and spawn failures ([#747](https://github.com/agents-market/main/issues/747)) ([90de405](https://github.com/agents-market/main/commit/90de405d89f0f7b0b82da00f2cd75a9f5442f6d9))

## [0.6.25](https://github.com/agents-market/main/compare/pipeline-action-v0.6.24...pipeline-action-v0.6.25) (2026-12-15)


### Bug Fixes

* **action:** uppercase markers, marketplace stage count, salvage continue ([#741](https://github.com/agents-market/main/issues/741)) ([941b0c3](https://github.com/agents-market/main/commit/941b0c344ec34ba6619d302d149993dfaf0fe29e))

## [0.6.24](https://github.com/agents-market/main/compare/pipeline-action-v0.6.23...pipeline-action-v0.6.24) (2026-12-15)


### Bug Fixes

* **action:** price Anthropic from its table, name server mode, blank commit_id ([#735](https://github.com/agents-market/main/issues/735)) ([c46b686](https://github.com/agents-market/main/commit/c46b686b12df252884b3786ce4bb3cb8dbdd14be))

## [0.6.23](https://github.com/agents-market/main/compare/pipeline-action-v0.6.22...pipeline-action-v0.6.23) (2026-12-15)


### Bug Fixes

* **action:** reject prose as regex paths, keep review anchor SHA, report update flag ([#729](https://github.com/agents-market/main/issues/729)) ([663f8f2](https://github.com/agents-market/main/commit/663f8f22bb8ae62d110efac38b362d0b31273550))

## [0.6.22](https://github.com/agents-market/main/compare/pipeline-action-v0.6.21...pipeline-action-v0.6.22) (2026-12-15)


### Bug Fixes

* **action:** share runtime pricing resolver, flag dropped inline comments, fix review-order comments ([#724](https://github.com/agents-market/main/issues/724)) ([60ad4a0](https://github.com/agents-market/main/commit/60ad4a0eb159b65028b9126385b045c15a45f059))

## [0.6.21](https://github.com/agents-market/main/compare/pipeline-action-v0.6.20...pipeline-action-v0.6.21) (2026-12-14)


### Bug Fixes

* **action:** injective stage output keys, review 422 fallback, credential preflight ([#717](https://github.com/agents-market/main/issues/717)) ([9f778ed](https://github.com/agents-market/main/commit/9f778edb42934384776e09754241cb772ba3abdf))

## [0.6.20](https://github.com/agents-market/main/compare/pipeline-action-v0.6.19...pipeline-action-v0.6.20) (2026-12-14)


### Bug Fixes

* **action:** sanitize stage output keys, keep real finding paths, filter more credential names ([#709](https://github.com/agents-market/main/issues/709)) ([27ca024](https://github.com/agents-market/main/commit/27ca024533817423680eaaf87d0643b540c94b44))

## [0.6.19](https://github.com/agents-market/main/compare/pipeline-action-v0.6.18...pipeline-action-v0.6.19) (2026-12-14)


### Bug Fixes

* **action:** reject injected output keys and tell the fallback story truthfully ([#701](https://github.com/agents-market/main/issues/701)) ([62d70a9](https://github.com/agents-market/main/commit/62d70a9c2fa05b0fde9e13ecc44dca5d11ffa2d7))

## [0.6.18](https://github.com/agents-market/main/compare/pipeline-action-v0.6.17...pipeline-action-v0.6.18) (2026-12-14)


### Bug Fixes

* **action:** keep the wrapper entry on the primary's models and admit the provider default fallback ([#694](https://github.com/agents-market/main/issues/694)) ([9ccd506](https://github.com/agents-market/main/commit/9ccd5069f0ab2874dd4709fbf63c04526aef2f0e))

## [0.6.17](https://github.com/agents-market/main/compare/pipeline-action-v0.6.16...pipeline-action-v0.6.17) (2026-12-14)


### Bug Fixes

* **action:** inherit the configured primary model and require a useful same-provider fallback ([#685](https://github.com/agents-market/main/issues/685)) ([b0fa492](https://github.com/agents-market/main/commit/b0fa4923c014150a23e5e21e580ae0403a6bd268))

## [0.6.16](https://github.com/agents-market/main/compare/pipeline-action-v0.6.15...pipeline-action-v0.6.16) (2026-12-14)


### Bug Fixes

* **action:** price the complex model and keep a same-provider fallback ([#678](https://github.com/agents-market/main/issues/678)) ([c525807](https://github.com/agents-market/main/commit/c5258073b53abf7fa9dc7bb3dc28c548a0cf284f))

## [0.6.15](https://github.com/agents-market/main/compare/pipeline-action-v0.6.14...pipeline-action-v0.6.15) (2026-12-14)


### Bug Fixes

* **action:** use the fallback model on gateways and count fallback-only runs ([#671](https://github.com/agents-market/main/issues/671)) ([cebaf11](https://github.com/agents-market/main/commit/cebaf11879c957bfb1028b8f265613f8c8e66f72))

## [0.6.14](https://github.com/agents-market/main/compare/pipeline-action-v0.6.13...pipeline-action-v0.6.14) (2026-12-14)


### Bug Fixes

* **action:** send the resolved fallback model to the fallback provider ([#665](https://github.com/agents-market/main/issues/665)) ([bf1b296](https://github.com/agents-market/main/commit/bf1b296be6d4943bad7b6a0360397756b8606754)), closes [#661](https://github.com/agents-market/main/issues/661) [#662](https://github.com/agents-market/main/issues/662) [#663](https://github.com/agents-market/main/issues/663)

## [0.6.13](https://github.com/agents-market/main/compare/pipeline-action-v0.6.12...pipeline-action-v0.6.13) (2026-12-13)


### Bug Fixes

* URL-shaped secrets (DATABASE_URL, REDIS_URL) pass the expansion fil ([#654](https://github.com/agents-market/main/issues/654)) ([fcdd29d](https://github.com/agents-market/main/commit/fcdd29dd59e108c0307b032ee1538a08b1783891))

## [0.6.12](https://github.com/agents-market/main/compare/pipeline-action-v0.6.11...pipeline-action-v0.6.12) (2026-12-13)


### Bug Fixes

* **action:** findings identity, file-level paths, and the stale source cache ([#646](https://github.com/agents-market/main/issues/646)) ([7fa66e3](https://github.com/agents-market/main/commit/7fa66e3d5f1c89c4e5143a8500b410d4d14b93bb))

## [0.6.11](https://github.com/agents-market/main/compare/pipeline-action-v0.6.10...pipeline-action-v0.6.11) (2026-12-13)


### Bug Fixes

* **action:** charge the salvage budget per document end, not per brace ([#638](https://github.com/agents-market/main/issues/638)) ([c38e3a4](https://github.com/agents-market/main/commit/c38e3a41ddc0c46c345eaf3fcb06842bd052f28d))
* **action:** price the primary and opencode models by the ids the tables know ([#639](https://github.com/agents-market/main/issues/639)) ([550a579](https://github.com/agents-market/main/commit/550a579553d464cebdb656b2f46d4313d191b81e))

## [0.6.10](https://github.com/agents-market/main/compare/pipeline-action-v0.6.9...pipeline-action-v0.6.10) (2026-12-13)


### Bug Fixes

* **action:** price a fallback call with the fallback's own resolver ([#631](https://github.com/agents-market/main/issues/631)) ([f55d5a1](https://github.com/agents-market/main/commit/f55d5a1d4801416fbc0d1a1805c531c006ba1a60))
* Default `fallback_provider: 'openai'` crashes every run whose prima ([#629](https://github.com/agents-market/main/issues/629)) ([dca2374](https://github.com/agents-market/main/commit/dca23742fd4e1a970ce4acccf72c6e0f5b718e38))
* SARIF tool version is hardcoded to 0.4.0 while the package is at 0. ([#628](https://github.com/agents-market/main/issues/628)) ([4aa1f67](https://github.com/agents-market/main/commit/4aa1f678d5945371ece586235cc28b2cf37a19db))

## [0.6.9](https://github.com/agents-market/main/compare/pipeline-action-v0.6.8...pipeline-action-v0.6.9) (2026-12-13)


### Bug Fixes

* **fallback:** count a stage that names the fallback provider ([#621](https://github.com/agents-market/main/issues/621)) ([920c66e](https://github.com/agents-market/main/commit/920c66ebdd53fa88924c6e8cbe5a46e73572f254))
* **runtime:** one JSON prompt, not five hand-copied literals ([#620](https://github.com/agents-market/main/issues/620)) ([d0405a5](https://github.com/agents-market/main/commit/d0405a53b7ce07630cd26c42ff440ad97b478f77))

## [0.6.8](https://github.com/agents-market/main/compare/pipeline-action-v0.6.7...pipeline-action-v0.6.8) (2026-12-13)


### Bug Fixes

* FallbackProvider.generateJson drops the JSON-only prompt shaping th ([#612](https://github.com/agents-market/main/issues/612)) ([e3f38c8](https://github.com/agents-market/main/commit/e3f38c895874fed54e3609bcf97e20fdc17329bc))

## [0.6.7](https://github.com/agents-market/main/compare/pipeline-action-v0.6.6...pipeline-action-v0.6.7) (2026-12-13)


### Bug Fixes

* allow_shell consent is bypassed by a shell stage nested in loop.bod ([#605](https://github.com/agents-market/main/issues/605)) ([8daa098](https://github.com/agents-market/main/commit/8daa098507175fec6564dfece14056d5c7aaf153))

## [0.6.6](https://github.com/agents-market/main/compare/pipeline-action-v0.6.5...pipeline-action-v0.6.6) (2026-12-11)


### Bug Fixes

* **action:** a local run enforces the spec's limits and defaults ([#570](https://github.com/agents-market/main/issues/570)) ([371286a](https://github.com/agents-market/main/commit/371286a45b1b26f2c1ce15126b886918d3438284)), closes [#547](https://github.com/agents-market/main/issues/547)
* **action:** cost_primary_usdc carries the whole cost when fallback is off ([#564](https://github.com/agents-market/main/issues/564)) ([caf4d85](https://github.com/agents-market/main/commit/caf4d859a680f4d3a5e572108008ffc4f3dc196b)), closes [#549](https://github.com/agents-market/main/issues/549)
* **action:** generateJson goes through the fallback wrapper's accounting ([#571](https://github.com/agents-market/main/issues/571)) ([59b1baf](https://github.com/agents-market/main/commit/59b1bafea906ad7fd7efc7f716e4fbd2f69b552c)), closes [#543](https://github.com/agents-market/main/issues/543)
* **action:** keep the action's own inputs out of spec expansion ([#563](https://github.com/agents-market/main/issues/563)) ([f5820f6](https://github.com/agents-market/main/commit/f5820f66e0477319c60c17a6acdffc5b55275d5b)), closes [#548](https://github.com/agents-market/main/issues/548)
* **action:** the review body badge uses the action's own status ([#566](https://github.com/agents-market/main/issues/566)) ([2bce758](https://github.com/agents-market/main/commit/2bce758e6e84b8a38eee4b6bf8bf07b2b65d3ee1)), closes [#546](https://github.com/agents-market/main/issues/546)
* Boolean inputs only accept the exact lowercase strings 'true'/'1' ([#551](https://github.com/agents-market/main/issues/551)) ([c682d8d](https://github.com/agents-market/main/commit/c682d8d5b274f9af34446c4176ce1c99cf6e4650))
* Fallback-served calls are priced at the primary provider's model ([#552](https://github.com/agents-market/main/issues/552)) ([2f042be](https://github.com/agents-market/main/commit/2f042bea073602758f3467c574784631be0a09f9))
* Plain-text findings fallback silently drops uppercase severities ([#556](https://github.com/agents-market/main/issues/556)) ([4330afd](https://github.com/agents-market/main/commit/4330afda406ce094f1f67bc321cb0bdcdae7e5a5))

## [0.6.5](https://github.com/agents-market/main/compare/pipeline-action-v0.6.4...pipeline-action-v0.6.5) (2026-12-10)


### Bug Fixes

* **pipeline-action:** bound the salvage scan, accept SHA-256 markers, retry MiniMax 429s ([#472](https://github.com/agents-market/main/issues/472)) ([7efb76a](https://github.com/agents-market/main/commit/7efb76a1d96fc67a98e433a09876203eb8f23436))
* **pipeline-action:** one provider, one key for the fallback gate ([#526](https://github.com/agents-market/main/issues/526)) ([65a6de9](https://github.com/agents-market/main/commit/65a6de98e8e7b68c448c6b7ca86f48099830f52f))
* primary_model accepts a whitespace-only value, which reaches pickPr ([#516](https://github.com/agents-market/main/issues/516)) ([f87013e](https://github.com/agents-market/main/commit/f87013e7061fcdff40113508b4c6c7e1259e22ab))

## [0.6.4](https://github.com/agents-market/main/compare/pipeline-action-v0.6.3...pipeline-action-v0.6.4) (2026-12-09)


### Bug Fixes

* `readInputs(env)` ignores its `env` argument for every input except ([#452](https://github.com/agents-market/main/issues/452)) ([6132bb8](https://github.com/agents-market/main/commit/6132bb8f4594d8c8fe85b92bf07e9f9ea1dd2164))
* **pipeline-action:** primary_provider default makes the provider input a no-op ([#443](https://github.com/agents-market/main/issues/443)) ([62f879a](https://github.com/agents-market/main/commit/62f879a3f0169d0a27ac700e623a0ab8359440e0))
* **pipeline-action:** read the declared inputs, keep the key with its provider ([#420](https://github.com/agents-market/main/issues/420) [#423](https://github.com/agents-market/main/issues/423) [#424](https://github.com/agents-market/main/issues/424) [#426](https://github.com/agents-market/main/issues/426) [#427](https://github.com/agents-market/main/issues/427) [#428](https://github.com/agents-market/main/issues/428) [#429](https://github.com/agents-market/main/issues/429)) ([#470](https://github.com/agents-market/main/issues/470)) ([c67b74c](https://github.com/agents-market/main/commit/c67b74c2b54917d56436660073df94998b45f9fd))

## [0.6.3](https://github.com/agents-market/main/compare/pipeline-action-v0.6.2...pipeline-action-v0.6.3) (2026-12-08)


### Bug Fixes

* **pipeline-action:** the cost output is what the run spent, not a multiplier for a mode ([414c612](https://github.com/agents-market/main/commit/414c612d806bf4af3dcb876472a1e430ce9c83d3))
* **pipeline-action:** the cost output is what the run spent, not a multiplier for a mode ([7bf6b12](https://github.com/agents-market/main/commit/7bf6b1221ee53f9127f10ad2fee595bed3ba5f03))

## [0.6.2](https://github.com/agents-market/main/compare/pipeline-action-v0.6.1...pipeline-action-v0.6.2) (2026-12-06)


### Bug Fixes

* **action:** declare severity_threshold and fail_on in the manifest ([#326](https://github.com/agents-market/main/issues/326)) ([aebbfc5](https://github.com/agents-market/main/commit/aebbfc594f3a5e864d2763aa654178631c2ff603))

## [0.6.1](https://github.com/agents-market/main/compare/pipeline-action-v0.6.0...pipeline-action-v0.6.1) (2026-12-06)


### Bug Fixes

* **pipeline-action:** bundle the runtime effort fix ([#332](https://github.com/agents-market/main/issues/332)) ([43bc006](https://github.com/agents-market/main/commit/43bc00602bedec106f9b0c6d58cb8db637e0430b))

## [0.6.0](https://github.com/agents-market/main/compare/pipeline-action-v0.5.0...pipeline-action-v0.6.0) (2026-12-04)


### Features

* **pipeline-action:** the sources and the metadata the package page needs ([83fa389](https://github.com/agents-market/main/commit/83fa389f12334a11248f90fcd6d0f3786c0bf066))

## [0.5.0](https://github.com/agents-market/main/compare/pipeline-action-v0.4.15...pipeline-action-v0.5.0) (2026-12-02)


### Features

* **pipeline:** a tool stage works on every host, and the server path is tested ([1cef940](https://github.com/agents-market/main/commit/1cef9408acc94ee6e20536a0a9b5a987c6346891))


### Bug Fixes

* **action:** write the action outputs as they are, not escaped ([084fc93](https://github.com/agents-market/main/commit/084fc932c50108d2f514ed7d630526fd2b752a9a))

## [0.4.15](https://github.com/agents-market/main/compare/pipeline-action-v0.4.14...pipeline-action-v0.4.15) (2026-11-30)


### Bug Fixes

* **pipeline-action:** the bundle must carry the runtime — the CI build left it outside ([713d166](https://github.com/agents-market/main/commit/713d166e15cab756ef447610d91abcc36de685bc))

## [0.4.14](https://github.com/agents-market/main/compare/pipeline-action-v0.4.13...pipeline-action-v0.4.14) (2026-11-25)


### Bug Fixes

* **гейт:** тесты pipeline-action не умирают по таймауту под нагрузкой ([a9e3ae8](https://github.com/agents-market/main/commit/a9e3ae8207b0560569c96378883eec4a3f1a34ef))

## [0.4.13](https://github.com/agents-market/main/compare/pipeline-action-v0.4.12...pipeline-action-v0.4.13) (2026-11-06)


### Bug Fixes

* **sync:** the README the standalone receives must name a commit that exists ([9e3d98f](https://github.com/agents-market/main/commit/9e3d98f62c8719d113f2a8514ffaf8b73bea1444))

## v0.4.12 (2026-10-28) — the mock run answers the schema, and the local run is the paid run

> **Patch release.** The mock fix of v0.4.11 was half a fix: it made the mock
> reach the stage, and then the stage refused the answer. Found by running the
> published bundle against the seven published specs.

### Fixed

- **A mock run could not pass a `structured_json` stage.** The mock echoed
  the prompt, and an echo is not JSON: `LLM output is not valid JSON:
  Unexpected token 'm', "[mock pipel"... is not valid JSON`. Every published
  spec answers in `structured_json`, so `mock: true` — the dry run a consumer
  does before spending money — could not run a single one of them. The mock
  now answers the way the runtime's own schema mock does: by the schema the
  stage declares, then by the field paths, then by a placeholder. One
  implementation, shared with the CLI (`mockStageAnswer` in
  `pipeline-runtime`).
- **A local run was a laxer pipeline than the paid one.** The stage was
  copied into the runtime by a whitelist of fourteen fields, and everything
  it did not name was dropped: `output_schema` (so the schema was never
  checked on the runner, while the marketplace checked it), `output_retry`,
  `when`, `loop`, `retry`, `maxTokens`, `model_params`, `depends_on`,
  `inputs`, `needs`, `requires`, `uses_version`. A spec could be green
  locally and fail on the marketplace with `OUTPUT_VALIDATION_FAILED`. The
  stage now reaches the runtime whole.

The honest limit of a mock: the answer satisfies a schema **by
construction**, so a dry run proves the spec is executable — it does not
prove the model can satisfy the schema. A pattern cannot be guessed, so the
check still fires.

## v0.4.11 (2026-10-28) — the dry run works on a real spec

> **Patch release.** Found the same way the three defects of v0.4.10 were
> found: by running the published bundle against a spec that names its
> provider.

### Fixed

- **A mock run died on every real spec.** Every published spec names its
  provider in every stage, and a stage that names a provider is looked up in
  the registry — where a mock run registers only `mock`. So the mock run died
  with `Provider 'minimax' is not registered. Available providers: mock`.
  The dry run, the one thing a consumer runs before spending money, was the
  one thing that could not run. The run is now told it is a mock run, and
  the mock answers whatever the stage declares — the same move the CLI
  makes for its `--mock`.

## v0.4.10 (2026-10-28) — the declared defaults reach the stage, and the fallback stops killing it

> **Patch release.** Three defects, found by running the published `dist` of
> v0.4.9 against the seven published specs — not by reading the code. Every
> one of them killed a consumer's run, and two of them killed it with a
> message that pointed away from the cause.

### Fixed

- **The Action did not merge the declared defaults of the inputs.** A spec
  declares `inputs: { provider: { default: minimax }, model: { default:
  MiniMax-M3 } }` and a stage reads `${input.provider}`. The CLI and the
  server merged those defaults; the Action handed the runtime the consumer's
  `inputs_json` as it was, so the reference stayed literal text and the run
  died with `Provider '${input.provider}' is not registered`. That is the
  exact rollback of 3.3.2 (22.10) — the one that killed the review of every
  consumer with a single secret. The Action now merges the same way, and an
  input the consumer DID pass is never overwritten by its default.
- **An active fallback renamed the provider and broke every spec that names
  one.** The wrapper called itself `fallback` and the registry was built from
  that one wrapper, so a stage asking for its own provider (`provider:
  ${input.provider}` = `openai`) found nothing and died with `Provider
  'openai' is not registered. Available providers: fallback`. All seven
  published specs name their provider in all 21 stages, so they died as soon
  as a fallback was configured — and a fallback is configured by default. The
  wrapper now answers to the primary provider's name (it IS the primary, with
  a second chance attached), and the fallback is registered under its own
  name, so both are found.
- **A fallback that could not be built died in silence.** The error from
  `pickProvider` was swallowed into `fallback = null`, so the run had no
  fallback and no message about it — the configuration mistake was invisible.
  The Action now says why the fallback is gone: `[fallback] disabled: …`.
- **The list of models had two sources of truth.** The registry promised one
  set of ids, the adapters enforced another, and they had drifted: the openai
  adapter did not know `gpt-4o-mini` (the Action's own default fallback
  model), the anthropic adapter knew three of the five ids the registry
  promised, and the openrouter adapter listed six ids of which four do not
  exist on OpenRouter — including the only real MiniMax id there
  (`minimax/minimax-m3`), which made MiniMax through OpenRouter impossible.
  The adapters now read the registry, so the promise the registry makes is the
  promise the runtime keeps. The default model of the openrouter adapter is
  `openai/gpt-4o` now: the old one (`MiniMax/MiniMax-M2.7`) does not exist on
  OpenRouter, so a stage without an explicit model called a 404.

## v0.4.9 (2026-10-22) — a shell stage runs locally, and only if you say so

> **Minor release.** The Action could not run a `shell:` stage at all: it built
> the server's dependencies for both modes, so even the local mode was refused
> by the runtime. Now it runs — and refuses when you did not ask for it.

### Features

- **A local run executes `shell:` stages.** The local mode (your own provider
  key, no marketplace key) gets `isLocal: true` and a real `NodeShellExecutor` —
  the same wiring the CLI has. Before, the Action always said `isLocal: false`,
  so the runtime refused the stage.
- **New input `allow_shell` (default `false`).** A pipeline from the
  marketplace can ask to run commands on your runner: your tokens, your
  secrets, your network. Without this input the run stops and says which
  stage asks for what — `pipeline "x" asks to run `python3 verify.py` (stage
  "verify"). Set allow_shell: true if you trust the author`. No mode enables
  shell stages by default.
- **The server path always refuses**, opt-in or not: the marketplace is not a
  place to run commands from a catalogue.

### Fixed

- **The refusal named no stage.** The executor is handed a command, not a
  stage, so it said `<unknown>`; the runtime now fills in the real stage id.

## v0.4.7 (2026-10-22) — the version the PR comment names is the version that ran

> **Patch release.** The second surface that printed a version of its own.

### Fixed

- **The review comment the Action posts on the PR said `v0.3.3`** while the
  package was at 0.4.x. v0.4.6 fixed the run log, which was the surface the
  drift was noticed on; the PR comment was the same hand-written constant in
  a second file, and it is the surface a consumer actually reads — a comment
  that names a release that never existed is worse than a log line that does,
  because it is quoted in review threads. The version now comes from
  `package.json` in both places.

## v0.4.6 (2026-10-22) — the version the log prints is the version that ran

> **Patch release.** The version was a hand-written constant, and it lied.

### Fixed

- **The bundle printed a version that never existed.** Every tag from v0.4.3
  to v0.4.5 shipped a bundle that printed `pipeline-action v0.4.2`. The log
  line is the only place a consumer can see what actually ran, so an audit by
  log landed on a release that was never cut — and the drift was invisible,
  because the comment in the code and the tag agreed with each other and only
  the printed line disagreed. The version is now read from `package.json` at
  build time, so the bundle cannot drift from the package it was cut from.
- **The release process can no longer paper over a mismatch.** The publish
  workflow used to rewrite `package.json` to match the tag and carry on —
  which is exactly how the drift shipped. It now refuses a tag that does not
  match the package, and the sync workflow checks the built bundle against
  `package.json` before it is allowed to push.

## v0.4.5 (2026-10-21) — the CLI package that exists, and the runtime fix

> **Patch release.** Two things that made the Action unusable, plus the runtime
> fix the `model_params` support depends on.

### Fixed

- **The Action installed a package that was never published.** It asked for
  `agentsmarket/cli`; the published package is `@agentsmarket/cli`. Every run
  failed at the install step with a 404. The error message now names the
  version gap and the `AGENTSMARKET_CLI` override instead of reporting a bare
  "not found".
- **`model_params` is read by the runtime** (bundled here): a stage can now
  carry `model_params.temperature` and the runner passes it through, instead of
  the parameter being silently dropped.

### Added

- **Server-side execution.** The Action can run the pipeline on the
  marketplace instead of locally, which is what a paid pipeline needs: the
  author's price is paid per call, and the spec never leaves the server.
- **`AGENTSMARKET_CLI`** — override the CLI the Action invokes, for testing a
  build that is not on npm yet.

## [0.4.3](https://github.com/agents-market/main/compare/pipeline-action-v0.4.2...pipeline-action-v0.4.3) (2026-10-07)


### Bug Fixes

* **lint:** clear 18 pre-existing tsc errors blocking the lint step ([59cb075](https://github.com/agents-market/main/commit/59cb0750f37db45dfe0fa16796d9456aaf0f5aac))
* **pipeline-action:** drop findings without file/line metadata; emit findings_skipped_no_metadata counter ([#19](https://github.com/agents-market/main/issues/19)) ([214695b](https://github.com/agents-market/main/commit/214695b513d4c47bf3ae54fa1d2d2f6e82c179dd))
* **pipeline-action:** remove broken runs.pre + add manifest contract gate ([304435d](https://github.com/agents-market/main/commit/304435d3e42adce07c23bb5e5bfa1d1bf3260f9e))

## v0.4.3 (2026-09-27) — raw-JSON findings fix + observability (patch)

> **Patch release.** Fixes a high-severity operator-facing bug in style-review pipelines where findings lacking a `file` field were pushed to the GitHub PR Comments API with `path: "analyze_style"`, which the API rejected with HTTP 422 (`pull_request_review_thread.path "could not be resolved"`). Also adds first-class observability for the bug class — a new action output counter + warning notice — so operators see the issue directly instead of silently missing findings.

### Fixed

- **Findings with `file` defaulted to stageId are no longer pushed to the PR Comments API.** When the LLM emitted findings without a `file` field (typical for style-review prompts asking for `region`/`line_range` instead of `file`/`line`), the action's `formatFindings()` normalized the missing `file` to the stageId (e.g., `"analyze_style"`). The wrapper's inline-comment filter accepted these (both `f.line` and `f.file` truthy) and passed `path: "analyze_style"` to the GitHub PR Comments API, which rejected it with `422 pull_request_review_thread.path "could not be resolved"`. The action now drops these findings with `formatFindingsWithStats()` (new function), which preserves the back-compat `formatFindings()` signature. File-level findings without a `line` field still surface in the summary — only findings with a `line` and a missing real `file` are dropped, since those are the ones the API would reject.

### Added

- **`findings_skipped_no_metadata`** action output — integer count of findings dropped because their `file` defaulted to the stageId. Non-zero value is a clear signal that the stage prompt needs updating (LLM is emitting `region`/`line_range` style metadata instead of `file`/`line`). See TASKS row 113 for context.
- **`formatFindingsWithStats(rawOutput) → { findings, stats }`** — new exported TypeScript function alongside the back-compat `formatFindings(rawOutput) → ReviewFinding[]`. Same `findings` shape; adds `stats.no_file` counter for observability.
- **`FormatStats` / `FormatResult` interfaces** — new exported types alongside the existing `ReviewFinding` / `Severity` types.
- **`humanizeStageId(id)`** — new exported utility Title-Casing snake_case stage IDs in the Actions summary headings (`### profile_style` → `### Profile Style`).
- **Warning notice in CI logs when `stats.no_file > 0`** — points the operator at the exact prompt field that's missing and references the prompt update needed for the fix to be complete.

### Required companion fix chain (Day 49-50 PR chain)

v0.4.3 became operationally usable only when the consumer ecosystem caught up. Five coordinated changes landed in order, each gating the next:

#### 1. PR #29: `web3eco/shared-actions` wrapper SIGPIPE fix + prompt update (MERGED 2026-09-27T22:48:25Z, commit `0f9b160`)

- **SIGPIPE on line 102 of the wrapper.** When the LLM emitted an unanchored finding and the wrapper pushed `path: <stageId>` (e.g. `path: "analyze_style"`) to the GitHub PR Comments API, GitHub returned `422 pull_request_review_thread.path "could not be resolved"`. The wrapper re-raised the exception out of the `pipe(...)` subshell, and Bash propagated it as `SIGPIPE` (signal 13) on a closing pipe, masking the real cause. The fix silences the 422 to a non-fatal warning so the rest of the pipeline runs to completion; v0.4.3's `formatFindingsWithStats()` then ensures these never reach the API in the first place.
- **Prompt updates** to `analyze_style` + `aggregate_style` stages requiring an explicit `file` field instead of the previous `region` / `line_range` style metadata.

#### 2. Monorepo row-113 follow-up: `examples/pipelines/style-review.yaml` (commit `0ad45810`)

The canonical consumer-facing pipeline example in this monorepo's `examples/pipelines/style-review.yaml` was updated to require `file` (and `line`) in the prompt schema. Without this, downstream consumer workflows continue drifting back to the broken prompt that emits `region` / `line_range` and triggers the drop path. With this in place, `formatFindingsWithStats()` stops dropping findings as unanchored metadata.

#### 3. PR #30: `web3eco/shared-actions` yaml pipeline `file` field sync (MERGED 2026-09-27T23:27:17Z)

Mirrors the monorepo follow-up on the shared-actions side: `.github/pipelines/style-review.yaml` in `web3eco/shared-actions` now enforces `file` in the prompt schema. Aligns both canonical pipeline files so consumer repos pulling either source get the corrected prompt.

#### 4. PR #51: `web3eco/blockchain` SHA bump to `a2ef58e` (MERGED 2026-09-27T23:00:14Z)

The first end-to-end validation of the v0.4.3 chain. The consumer repo bumped from `@de0dbbf` (v0.4.1, manifest broken) to `@a2ef58e` (v0.4.3). All 7 CI checks green on PR #51 confirms:

- v0.4.3's manifest contract gate (`scripts/validate-action-manifest.mjs`) accepts the action.
- `formatFindingsWithStats()` drops unanchored findings cleanly.
- The shared-actions wrapper handles the residual 422 gracefully (post-#29 SIGPIPE fix).
- Inline PR comments flow through to GitHub for findings with valid `file` + `line`.

#### 5. Day 50 consumer-side CI prerequisites (PRs #50, #54 in `web3eco/blockchain`)

Unblocks the chain by fixing the consumer repo's CI plumbing before PR #51 could merge.

- **PR #50** lefthook `commit-msg` hook fix. Switched the positional-argument syntax to `{1}` so the conventional-commit message reaches the validator intact.
- **PR #54** commitlint config rename `.mts` → `.cjs`. Commitlint v19 does not resolve the `.mts` extension on Node 20 by default; renaming to `commitlint.config.cjs` lets the config load.

### Without the companion chain

Without the consumer-side fixes above, the LLM continues emitting `region` / `line_range`. v0.4.3 then correctly drops those findings (with the new warning notice + `findings_skipped_no_metadata` counter); no SIGPIPE, no 422 storm. The chain exists because the goal is inline PR comments, not silent drops.

### Migration

No action required. All changes are additive and the `formatFindings()` signature is preserved. `v0.4.1` consumers MUST upgrade to `@v0.4.2` or `@v0.4.3`; see the v0.4.2 entry below for the manifest-loading bug fix that v0.4.1 shipped with. Consumer repos running style-review pipelines should also pull the updated `examples/pipelines/style-review.yaml` (or the shared-actions equivalent) so the prompt emits `file` + `line` instead of `region` / `line_range`.

---

## v0.4.2 (2026-09-27) — manifest contract fix (patch)

> **Patch release.** Same cumulative feature surface as v0.4.1. Fixes a manifest-loading bug introduced in v0.3.0 that made every release from v0.3.0 through v0.4.1 silently non-runnable on the GH runner — discovered the moment a real consumer (web3eco/blockchain) bumped from `258891e` (v0.2.1, works) to `de0dbbf` (v0.3.1+, broken). The unit test suite and typecheck all passed against the broken manifest because the runner validates the contract AT LOAD TIME, after the JS bundle is shipped.

### Fixed

- **`runs.pre:` removed.** v0.3.0 introduced a pre-flight schema validation step in `runs.pre:`, but wrote it in YAML sequence form (composite-action step syntax). The runner rejects it at load time with `Unexpected type 'SequenceToken' encountered while reading 'pre'. The type 'StringToken' was expected.` and refuses to load the action at all. The pre-step's job ("don't let a malformed pipeline.yaml reach the LLM provider") was already done by `run.ts` (env expansion → YAML parse → `stages[]` shape check → exits non-zero before any provider call). The pre-step was marginal value at the cost of an unusable manifest, so it is gone.

### Added (gate)

- **`scripts/validate-action-manifest.mjs`** — JS manifest contract checker, no deps beyond `yaml`. Runs in `.husky/pre-commit` and as the new `action-manifest` job in `.github/workflows/ci.yml`. Catches the v0.3.0..v0.4.1 class and adjacent errors (composite-vs-JS confusion, bare `pre:`, unknown Feather icons, invalid hex, missing required fields, non-string `outputs.value`).

### Migration

- `v0.3.x` consumers: drop in the upgrade, no workflow changes required.
- `v0.4.1` consumers (standalone tag): upgrade to `@v0.4.2` to actually load the manifest. v0.4.1 was published but unrunnable.

### Migration note for `web3eco/blockchain` row 109

The row-109 SHA bump from `@258891e` (v0.2.1) to `@de0dbbf` (v0.3.1) **fails** against `@v0.4.1` because v0.3.1+ is broken. It will succeed against `@v0.4.2` (manifest valid, same inline-comment + status-check features that the bump was meant to unlock).

---

## v0.4.1 (2026-09-27) — consolidation hotfix

> **Cumulative release.** v0.4.1 bundles all v0.3.2 → v0.4.0 features into a single release. Five parallel feature branches shipped in isolation while main never received their commits; downstream consumers installing `@v0.4.0` got an incomplete release missing v0.3.2/3/4 features. v0.4.1 restores the cumulative contract — every input/output from every merged feature is present in `action.yml`. **No breaking changes** — the union of features is additive on top of v0.3.1.

### Added (cumulative from v0.3.2 + v0.3.3 + v0.3.4 + v0.4.0)

#### v0.3.2 — `cost_usdc` + `timing_json` outputs
- New output `cost_usdc` — same value as `total_cost_usdc` (machine-readable for billing / runaway-PR detection).
- New output `timing_json` — `{"validate_ms":12,"fetch_source_ms":89,"run_pipeline_ms":1240,"format_output_ms":23}` per-stage wall-clock (ms).
- New modules: `src/cost.ts` (`computeCostInUsdc`), `src/timing.ts` (`Timings` class).

#### v0.3.3 — PR Review dedup
- New input `use_dedup_reviews` (default `true`) — switches to GitHub PR Review API for single-review-per-commit semantics.
- New module `src/post-review.ts` exporting `postReview()` + helpers (marker parse, body render, finding diff).

#### v0.3.4 — webhook notifications
- New inputs `webhook_url`, `webhook_format` (`slack|discord|teams|generic`, default `slack`).
- New output `webhook_status` (`sent|failed|skipped`).
- New module `src/notifier.ts` posting Slack/Discord/Teams payloads on pipeline completion.

#### v0.4.0 — provider fallback
- New inputs `primary_provider`, `primary_model`, `fallback_provider`, `fallback_model`, `fallback_on_error` (default `true`).
- New outputs `provider_used`, `cost_primary_usdc`, `cost_fallback_usdc`, `provider_primary_error`.
- New class `FallbackProvider` in `src/fallback.ts` wrapping two `Provider` instances and switching on transient errors.

#### v0.4.0 — SARIF 2.1.0 output format
- New input `output_format` (`json|sarif`, default `json`).
- New output `findings_sarif` — SARIF 2.1.0 `log` object suitable for `github/codeql-action/upload-sarif`.
- New module `src/formatters/sarif.ts` producing SARIF runs from `ReviewFinding[]`.

### Compatibility
- 100% additive over v0.3.1. All v0.2.x / v0.3.x consumers keep working unchanged.
- New inputs are optional with safe defaults (no required fields added).
- New outputs are present but empty when the corresponding feature is not exercised.

### Tests
- 168+ cumulative tests passing (per-feature test suites merged), 1 skipped unchanged.
- Canonical: 38/38 ✓.

### Standalone release note
- The standalone `agents-market/pipeline-action` repo tags v0.3.2 / v0.3.3 / v0.3.4 / v0.4.0 remain immutable with their partial content. **v0.4.1 is the first cumulative release** — install `@v0.4.1` for the union of all features.

---

## v0.4.0 (2026-09-27) — provider fallback (resilience)

> **Resilience release.** v0.4.0 introduces automatic fallback from the primary LLM provider to a secondary one when the primary returns a transient error (HTTP 429 rate-limit, HTTP 408 / connection timeout, HTTP 5xx server error). Defaults preserve v0.3.x behaviour exactly: when the fallback provider's API key is missing the wrapper is silently skipped — opt in by setting `OPENAI_API_KEY` (or any other provider key) and `fallback_provider` resolves automatically.

### Added

#### Provider fallback (TASKS row 105)
- **New action inputs** (all optional, with defaults that preserve v0.3.x):
  - `primary_provider` (enum `minimax | openai | anthropic`, default `minimax`) — explicit override; falls back to the legacy `provider` input when unset.
  - `primary_model` (string, default `MiniMax-M3`) — explicit override; falls back to the legacy `model` input when unset.
  - `fallback_provider` (enum, default `openai`) — secondary provider that catches transient primary failures. **Silently disabled** when the matching API key (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, etc.) is unset, so existing v0.3.x consumers that have never configured a fallback key see zero behaviour change.
  - `fallback_model` (string, default `gpt-4o-mini`) — model on the fallback provider.
  - `fallback_on_error` (enum `rate_limit | timeout | server_error | any`, default `any`) — which primary error classes trigger the fallback attempt.
- **New `src/fallback.ts`** exporting `FallbackProvider` (implements `LLMProvider` from `@agentsmarket/pipeline-runtime`), `classifyError`, `isRetryableError`, `BothProvidersFailedError`, `createFallbackProvider`, `MicroUsdcPricer`. Transparent passthrough when fallback is disabled (the wrapper's `name` mirrors the primary so existing `deps.provider.name === 'minimax'` assertions still pass).
- **`callProviderWithFallback(prompt, opts)`** — public entry point returning `{ result, provider_used: 'primary' | 'fallback', primary_error?: Error }`. Tries primary first; on a retryable error, switches to fallback; when both fail, throws `BothProvidersFailedError` with the primary error in `.primary` and the fallback error in `.fallback` (and chained via `Error.cause`).
- **Per-provider cost tracking** — `FallbackProvider.cost_primary_micro_usdc` and `cost_fallback_micro_usdc` accumulate micro-USDC per actual served call (model + token usage resolved via a `MicroUsdcPricer` injected at construction). `run.ts` overrides the runtime's `totalCostMicroUsdc` with the wrapper's total so the cost outputs reflect the actual served provider, not the stage-declared model.
- **New action outputs**:
  - `provider_used` — `'primary' | 'fallback'` (always `'primary'` when fallback is disabled).
  - `cost_primary_usdc` — micro-USDC attributable to primary calls.
  - `cost_fallback_usdc` — micro-USDC attributable to fallback calls (always `0.000000` when fallback never fired).
  - `provider_primary_error` — message of the most recent primary error that triggered a fallback attempt (empty when fallback never fired).
- **Step summary notice** — when fallback fires, `run.ts` emits `↻ provider fallback fired N/M calls (primary → fallback due to '<mode>' error class)` so the run summary tells operators the action degraded gracefully.

### Notes (semver)
- v0.4.0 is technically a "breaking change" semver-wise because the action input schema gains 5 new entries. **Existing consumers see zero behaviour change**: the new inputs all carry safe defaults, and `fallback_provider` is silently disabled when its API key is absent. Migration path for v0.3.x → v0.4.0: drop in the upgrade, no workflow changes required.
- Cost trade-off documented in `README.md`: fallback may add 10–30% per call when primary is more expensive (e.g. OpenAI gpt-4o-mini is ~10× pricier than MiniMax per input token). Configure `fallback_provider` deliberately.

### Tests (177 passing, 1 skipped — +18 from v0.3.x)
- `tests/provider-fallback.test.ts` (NEW) — 18 tests covering `classifyError`, `isRetryableError` × 4 modes, `FallbackProvider` × 6 integration scenarios (Test 1–6 per the task spec), and 2 `run()`-level wiring tests for the action outputs.
- Existing test helpers in `tests/{provider,run,provider-integration,pipeline-source}.test.ts` updated to include the 5 new `ActionInputs` fields + a "primary mirrors provider/model when unset" compatibility shim so the legacy test contracts (provider=openai selects OpenAIChatProvider, etc.) still hold.

### Compatibility
- 100% additive on the wire. All v0.3.2 inputs/outputs unchanged.
- `FallbackProvider` is transparent when `fallback_provider=null` (default after `resolveFallback` auto-disables on missing key): `deps.provider.name === primary.name` and the wrapper is a no-op passthrough.
- Error classification is independent of the existing `retry.ts` `defaultRetryable` predicate — the fallback wrapper uses its own focused classifier tailored to the `fallback_on_error` filter (e.g. `rate_limit` mode does NOT trigger on 5xx, where `defaultRetryable` would).
- `BothProvidersFailedError` carries both errors on the `cause` chain so a single `try/catch` at the action boundary can render full diagnostics.

---

## v0.3.4 (2026-09-27) — webhook notifications (Slack / Discord / Teams)

> 100% additive on top of v0.3.2. No breaking changes — existing consumers see zero behaviour change unless they opt in via the two new inputs (`webhook_url`, `webhook_format`) and read the new `webhook_status` output. Closes TASKS row 108.

### Added

#### Webhook notifications (TASKS row 108)
- New optional inputs:
  - `webhook_url` (string, no default) — incoming-webhook URL from Slack / Discord / Teams. Leave empty to disable. The URL embeds the signing secret — no extra auth header is sent.
  - `webhook_format` (enum `slack` | `discord` | `teams` | `auto`, default `auto`) — force a specific payload format, or auto-detect from the URL hostname (`hooks.slack.com` → slack, `discord.com/api/webhooks` → discord, `outlook.office.com/webhook` → teams, else `custom`).
- New output `webhook_status` (`sent` | `skipped` | `failed`) — outcome of the notification. `skipped` when `webhook_url` is empty (the default), `sent` on a 2xx response, `failed` on non-2xx / timeout / network error. Failures are non-fatal — the pipeline result is unaffected.
- New module `src/notifier.ts` with the public surface:
  - `notify(opts: { url, format, findings, summary, prContext }): Promise<NotifyResult>` — POST wrapper with `AbortController` timeout (5s).
  - `detectFormatFromUrl(url): WebhookFormat` — hostname sniffing for the `auto` mode.
  - `buildSlackPayload(findings, summary, prContext)` — Slack Block Kit (`blocks` array, mrkdwn, severity emoji + `toUpperCase()`).
  - `buildDiscordPayload(findings, summary, prContext)` — Discord embeds (`embeds` array, severity-coloured side bar, hex `color` per dominant severity).
  - `buildTeamsPayload(findings, summary, prContext)` — Microsoft Teams MessageCard (`@type: MessageCard`, `summary` + `sections` with facts + per-finding blocks, theme color).
  - `buildCustomPayload(findings, summary, prContext)` — minimal plain-JSON envelope for unknown webhook URLs.
- Uses Node 18+ builtin `fetch` — no new dependencies.

#### PR context resolution
- New `readPullRequestContextFromEnv()` helper in `src/run.ts` reads `GITHUB_REPOSITORY` + `GITHUB_EVENT_PATH` to populate `owner`, `repo`, `pull_number`, and `url` for the webhook payload. Falls back to empty fields for non-`pull_request` events (push, schedule, manual dispatch).

#### Wiring
- `run.ts` calls `notify()` after all v0.3.1/v0.3.2 outputs are written. The webhook call is the very last thing before the `✓ pipeline complete` notice, so summary / cost / timing / findings are all flushed to `$GITHUB_OUTPUT` before the optional network call.
- A failed webhook posts a `::notice::` line but does not change the pipeline exit code.

### Tests
- 5 new integration tests under `describe("notifier()", ...)` in `tests/notifier.test.ts`:
  - Slack Block Kit payload (blocks array, mrkdwn, severity fields) + auto-detect from `hooks.slack.com`.
  - Discord embeds payload (color hex per severity, title) + auto-detect from `discord.com/api/webhooks` (including `*.discord.com` subdomains).
  - Teams MessageCard payload (`summary` + `sections` with facts + per-finding blocks) + auto-detect from `outlook.office.com` and `outlook.office365.com`.
  - Empty / whitespace-only URL → `skipped` (no fetch).
  - Mock fetch returning HTTP 500 → `failed` with `http_status: 500`.
- Total: 164 tests passing, 1 skipped (159 baseline + 5 new).

### Compatibility
- 100% additive. v0.3.2 consumers still work — the new inputs default to "disabled" so `notify()` returns `skipped` and never touches the network unless a webhook URL is provided.

---

## v0.3.2 (2026-09-27) — additive cost + timing outputs

> 100% additive on top of v0.3.1. No breaking changes — existing consumers see zero behaviour change unless they read the two new outputs (`cost_usdc`, `timing_json`).

### Added

#### `cost_usdc` action output (TASKS row 101)
- New machine-readable output mirroring `total_cost_usdc` (same 6-decimal USDC value).
- Designed for downstream observability: dashboards, billing reconciliation, runaway-PR cost detection.
- Cost computation extracted from `run.ts` into a new pure function `computeCostInUsdc(usageMicroUsdc, contextModeMultiplier): number` in `src/cost.ts` for unit-testability.
- The `contextModeMultiplier` parameter threads the documented 1x/3x/10x/100x table from `CONTEXT_MODE_MULTIPLIERS`. Currently a no-op at 1.0 — the runtime already accounts for context fetching — but the API is wired through for forward compatibility.
- Step summary line `| Est. cost | ~$X.XXXXXX USDC |` continues to render via `writeActionSummary` (unchanged behaviour).

#### `timing_json` action output (TASKS row 110)
- New per-stage wall-clock output: `{"validate_ms":12,"fetch_source_ms":89,"run_pipeline_ms":1240,"format_output_ms":23}` — integer ms per stage.
- Backed by a new `Timings` class in `src/timing.ts` (`start()` / `end()` / `toJSON()` / `toJSONString()`) using built-in `performance.now()`. No new dependencies.
- Stages that were never `start()`'d default to 0 ms — partial instrumentation stays schema-stable.
- `run.ts` instruments all four stages: `fetch_source` (source cache), `validate` (YAML expand + load + spec sanity check), `run_pipeline` (LLM call + retry wrapper), `format_output` (findings extract/filter + summary + writeOutput calls).

#### Auto-suggestion bonus
- Step summary now logs a `⚡` `::notice::` line when `run_pipeline_ms > 5000` with a non-`diff` `context_mode`, suggesting `diff` (1x cost) for faster iterations. Skipped when `run_pipeline_ms <= 5000` or `context_mode === 'diff'`.

### Implementation notes
- `runPipelineV2` already returns per-stage timing via the `onStageComplete` hook (the `stage_<id>_ms` outputs). v0.3.2's `timing_json` is **action-side** timing only (the four lifecycle stages above) — it is orthogonal to the runtime's per-stage timing.
- All 14 outputs declared in `action.yml` (12 from v0.3.1 + 2 new).
- The `cost_usdc` value matches `total_cost_usdc` exactly. The new name standardizes on the convention used by the MiniMax x402 micropayment pipeline.

### Tests
- 2 new integration tests under `describe("run() — v0.3.2 outputs (cost_usdc + timing_json)", ...)` in `tests/run.test.ts`:
  - `cost_usdc` fires with non-empty value + matches the summary line.
  - `timing_json` has all 4 keys with positive numbers.
- Total: 159 tests passing, 1 skipped (unchanged).

### Compatibility
- 100% additive. v0.3.1 consumers still work — the new outputs are present in v0.3.2 but only have content when the action runs end-to-end. Existing `total_cost_usdc` / `total_ms` / `stage_<id>_ms` / `findings_*` outputs unchanged.

---

## v0.3.3 (2026-09-27) — PR Review deduplication (TASKS row 102)

> **Single PR Review per commit, edited on subsequent runs.** Replaces the per-push issue-comment flow with GitHub's PR Review API. Backward-compatible via the `use_dedup_reviews: false` opt-out.

### Added

#### `postReview()` helper
- New `src/post-review.ts` exporting `postReview({ octokit, owner, repo, pull_number, commit_sha, findings, severity_threshold, fail_on })` → `{ review_id, action: 'created' | 'updated', marker_sha }`.
- Algorithm:
  1. `octokit.rest.pulls.listReviews({ per_page: 100 })` — find an existing review carrying the session marker `<!-- ai-review-session:{commit_sha} -->`.
  2. **Hit** → `octokit.rest.pulls.updateReview({ review_id, body })` — rewrite the body with the new findings snapshot, an explicit diff row (new / resolved / changed-severity counts), and the latest marker.
  3. **Miss** (foreign review, malformed marker, or empty PR) → `octokit.rest.pulls.createReview({ commit_id, event: 'COMMENT', body, comments })` — fresh review anchored to `commit_sha` with inline comments for every finding with `file + line`.
- Marker format is a contract — `<!-- ai-review-session:{40-hex} -->` — and changing it requires a major version bump (orphaned reviews would be left in place).
- Pure-function helpers also exported: `parseSessionMarker`, `buildSessionMarker`, `diffFindings`, `findExistingReview`, `parseEmbeddedFindings`, `buildInlineComments`, `renderReviewBody`, `renderInlineCommentBody`, `countBySeverity`, `findingKey`.

#### `use_dedup_reviews` action input
- New optional input, default `true`. When `false`, consumers fall back to the v0.3.1 behaviour of posting a new issue-style comment per pipeline run (no dedup).
- Wired into `action.yml` under `inputs:` with the same default-true opt-out pattern used by `mock` / `fail_fast`.

### Why the PR Review API
- `pulls.updateReview` is PATCH-able — the body is editable; a single review record per PR is the natural unit for "the AI's review of commit X".
- Issue comments (`issues.createComment`) cannot be edited in-place as part of a dedup loop (every "create" is permanent).
- PR Reviews anchor to a specific commit via `commit_id` on creation and group inline comments under a single record — maintainers can dismiss / request-changes on the AI's review as a unit.

### Inline comment handling
- **CREATE**: every finding with a `file + line` becomes an inline review comment scoped to the review.
- **UPDATE**: the GitHub REST API does not currently allow bulk-replacing inline comments via `updateReview` (only the body is mutable). The new body carries the full `new / resolved / changed-severity` diff so maintainers see state changes without scrolling inline threads. v0.3.4 follow-up: per-comment `updateReviewComment` for in-place severity rewrites.

### Tests (28 new in `tests/post-review.test.ts`)
- 3 REQUIRED scenarios (TASKS row 102):
  1. First run on a fresh PR creates a new PR review with the session marker + inline comments. Verifies `createReview` is called with `commit_id`, `event: 'COMMENT'`, marker-bearing body, and the inline-comments array.
  2. Second run on a new commit finds the existing review by marker and edits it. Verifies `updateReview` is called with the same `review_id` and a new marker; `createReview` is NOT called.
  3. Session-marker parse handles malformed markers gracefully (truncated / non-hex / shorter SHAs). Falls back to fresh review — never silently overwrites a stranger's review.
- 25 additional pure-function tests for the helpers (marker round-trip, diff classification, embedded-findings parse, render functions, etc.).
- Total: 187 tests passing, 1 skipped (unchanged). Canonical: 38/38 ✓.

### Compatibility
- 100% additive. v0.3.1 / v0.3.2 consumers see zero behaviour change unless they read the new `use_dedup_reviews` input. Existing 14 outputs (12 from v0.3.1 + `cost_usdc` + `timing_json` from v0.3.2) unchanged.
- Old issue-style comments left in place (no migration). v0.3.3 dedup starts fresh from the first install.
- `postReview()` is also re-exported from `dist/index.js` so consumers wiring `actions/github-script` can `require('@agentsmarket/pipeline-action/dist/index.js')` for the helper directly.
- Distributed via `web3eco/shared-actions/.github/workflows/ai-code-review.yml` consumer workflow update — the new "Post PR review (dedup)" step inlines the same algorithm since the GitHub-script runtime can't import a TS module across packages.

---


## v0.4.0 (2026-09-27) — provider fallback + SARIF output

> 100% additive on top of v0.3.1. Existing v0.3.x consumers see zero behaviour change unless they explicitly opt into new inputs (`fallback_provider` for the resilience wrapper; `output_format='sarif'` for the new SARIF output). All v0.3.1 outputs preserved.

### Added — Provider fallback (TASKS row 105)

- **Resilience wrapper** — when `fallback_provider` is configured AND its API key is available, the primary provider is wrapped in a `FallbackProvider` that catches transient errors (HTTP 429 rate-limit, HTTP 408 / connection timeout, HTTP 5xx) and retries the same prompt on the fallback. Classified via `classifyError()` (focused predicate, not a copy of `defaultRetryable` from `retry.ts`). When both providers fail, throws `BothProvidersFailedError` carrying both original errors so a single boundary catch surfaces full diagnostics.
- **New outputs** (always written so consumers can read `provider_used='primary'` regardless of whether the fallback wrapper was active):
  - `provider_used` — `'primary' | 'fallback'` (which provider ultimately served the call)
  - `cost_primary_usdc` — micro-USDC cost of successful primary calls (6 decimals)
  - `cost_fallback_usdc` — micro-USDC cost of fallback calls (6 decimals)
  - `provider_primary_error` — last primary error message (empty when primary succeeded or fallback is disabled)
- **Wrapper cost semantics** — `cost_usdc == total_cost_usdc` regardless of fallback path. When fallback fires, the runtime's `totalCostMicroUsdc` is inaccurate (prices against the stage's declared model, not the fallback's actual model), so `run.ts` uses the wrapper's per-provider totals for the cost outputs.
- **Backward compat** — when `fallback_provider` is empty OR its API key is missing, the primary is used directly. `buildExecutorDeps` returns the same shape v0.3.x consumers expect; `deps.provider.name === 'minimax'` (and equivalents) continues to pass.

### Added — SARIF 2.1.0 output format (TASKS row 106)

- **New `output_format` input** — enum `summary` (default) \| `sarif`. Default preserves v0.3.x behaviour. Opt-in to `sarif` for SARIF 2.1.0 emission on the `findings_sarif` output.
- **New `src/formatters/sarif.ts`** — exports `formatFindingsAsSarif(findings, context)` returning a SARIF 2.1.0-compliant JSON document. Top-level shape: `{ $schema, version: "2.1.0", runs: [...] }`. Each run has `tool.driver` (name `agentsmarket-pipeline-action`, version `0.4.0`, rules) + `results` (one per finding).
- **Severity → SARIF `level` mapping** per GitHub Code Scanning guidance: `critical → error`, `high → error`, `medium → warning`, `low → note`. Anything else falls back to `note` (never emits an invalid level).
- **`ruleId`** — CWE when present (the only stable cross-scanner identifier Code Scanning recognizes), otherwise `REVIEW-<hash>` derived from a stable FNV-1a 32-bit hash of `(file, line, cwe, message)`.
- **`partialFingerprints.agentsmarketPipelineActionV1`** — same FNV-1a hash for dedup across runs (8 lowercase hex chars).
- **`versionControlProvenance`** — populated when `GITHUB_REPOSITORY` + `GITHUB_SHA` are set (typical for `pull_request` events). Anchors alerts to commits + branch in Code Scanning. Optional — omitted when context is empty.
- **`properties`** extension fields — surfaces `severity`, `confidence`, `recommendation`, `cwe` so the Code Scanning alert carries the full review context.
- **New `findings_sarif` output** — only written when `output_format='sarif'`. Backward compat: summary outputs (`findings_json`, `summary_only_findings_json`, `findings_count_json`, `status`, `failed_count`, `max_severity`) ALWAYS fire regardless of `output_format`. SARIF is built from the same `findings` array as `findings_json` to guarantee the two outputs are consistent (same source, different shape).
- **Consumer pattern** — upload via `github/codeql-action/upload-sarif@v3` with `category: agentsmarket-pipeline-action` to surface alerts in the PR Security tab. Example workflow in README §"SARIF Output".

### Tests
- 4 new integration tests under `describe("run() — SARIF output wiring (v0.4.0, integration)", ...)` in `tests/sarif-formatter.test.ts`:
  1. Emits `findings_sarif` when `output_format=sarif` with non-empty findings — verifies ruleId/level/location/message
  2. Does NOT emit `findings_sarif` when `output_format=summary` (default, backward compat)
  3. Emits empty SARIF log (`results=[]`, `rules=[]`) when pipeline has no findings (still valid SARIF)
  4. Produces SARIF JSON matching schema version 2.1.0 (parseable, `$schema` + `version` pinned, tool name + version set)
- 7 pure-function unit tests in the same file cover the formatter internals (severity mapping, fingerprint determinism, ruleId selection, multi-finding shape, versionControlProvenance conditional).

### Compatibility
- 100% additive. v0.3.x consumers see no behaviour change. New inputs default to no-op values. New outputs always emit (default empty string for `provider_used='primary'`, zero for the cost splits, empty for the error message).

### Files
- New: `src/formatters/sarif.ts` (~330 LOC), `tests/sarif-formatter.test.ts` (~280 LOC).
- Modified: `src/inputs.ts` (`OutputFormat` type + `normalizeOutputFormat` + `output_format` field on `ActionInputs`), `src/run.ts` (conditional emit + `buildSarifContext` helper + version bump to `0.4.0`), `action.yml` (`output_format` input + `findings_sarif` output), `README.md` (new "SARIF Output (v0.4.0)" section), `CHANGELOG.md` (this entry).



## v0.3.1 (2026-09-27) — output wiring hotfix

> **Critical hotfix.** v0.3.0's new outputs (`findings_json`, `summary_only_findings_json`, `findings_count_json`, `status`, `failed_count`, `max_severity`) were **not wired to action boundaries** — `output-formatter.ts` and `status-check.ts` computed them, but `run.ts` never called `writeOutput()` for them and `action.yml` never declared them. Consumers reading `${{ steps.X.outputs.findings_json }}` got empty strings. **v0.3.0 should not be used.** Upgrade to v0.3.1.

### Fixed
- **PR-review output wiring** — `run.ts` now calls `formatFindings`, `filterBySeverity`, `countFindings`, `readSeverityThresholdFromEnv`, `readFailOnFromEnv`, `computeStatus` after each pipeline run, then emits:
  - `findings_json` — full normalized `ReviewFinding[]` (severity, file, line, message, cwe, confidence, recommendation)
  - `summary_only_findings_json` — filtered by `severity_threshold` action input
  - `findings_count_json` — `{critical, high, medium, low}` counts
  - `status` — `passed | failed` (driven by `fail_on` action input, default `critical`)
  - `failed_count` — integer count of findings at or above `fail_on`
  - `max_severity` — highest severity seen, or empty string when no findings
- **Output declarations** — `action.yml` declares all 6 new outputs so GH Actions exposes them to consumer workflows (`${{ steps.X.outputs.findings_json }}` now returns real data).
- **`writeActionSummary`** now receives `findingsCount` + `filteredFindings` + `status` so the step summary shows the status badge, findings count, and "Findings above threshold" section when callers supply them.

### Compatibility
- 100% additive. v0.2.1 / v0.3.0 consumers still work — the new outputs are present in v0.3.1 too but only have content when the pipeline emits structured findings. Existing `result_json` / `total_ms` / `total_cost_usdc` / `stage_count` outputs unchanged.

## v0.3.0 (2026-09-27) — ⚠️ SUPERSEDED, DO NOT USE

> Single v0.3.0 release consolidating the core plumbing (Agent B) and output layer (Agent C) work. All changes are additive; v0.2.1 consumers see zero behaviour change unless they opt into the new inputs. **This release is incomplete — see v0.3.1 above. The 6 new outputs advertised below were computed but never wired to `${{ steps.X.outputs.* }}`, so consumer workflows reading them always got empty strings. Upgrade to v0.3.1.**

### Added — Core plumbing (Agent B)

#### `context_mode` input (TASKS row 90)
- New action input `context_mode` (enum: `diff` | `imports` | `related` | `full`, default `imports`) declaring how much code context the LLM sees beyond the PR diff:
  - `diff` — PR diff only (~1x cost baseline).
  - `imports` — diff + imported types (~3x, default).
  - `related` — diff + files importing changed files (~10x).
  - `full` — diff + every `.ts`/`.py` file in repo (~100x).
- The actual file-fetching is `pipeline-runtime`'s responsibility. This release wires the declaration through `ActionInputs` → `buildExecutorDeps` so a future runtime version that grows a `context_mode` reader picks it up without an action-side change.
- New `ContextMode` type, `SUPPORTED_CONTEXT_MODES`, `DEFAULT_CONTEXT_MODE`, and `normalizeContextMode()` validator in `src/inputs.ts`. Unknown values throw with the supported list + default in the error message.
- The `[provider=… model=…]` log tag in `run.ts` now includes `context=<mode>`.

#### Exponential backoff retry for 429 / 5xx
- New `src/retry.ts` exporting `withRetry<T>(fn, opts)` with a fully-typed `RetryOpts` interface (`maxRetries`, `baseDelayMs`, `maxDelayMs`, `jitter`, `retryableErrors`, `onRetry`, `sleep`).
- Retries ONLY on transient errors: HTTP 429, HTTP 5xx, SDK `RateLimitError`-class names, and the Anthropic literal `Token Plan usage limit reached`. 4xx other than 429 and auth errors short-circuit immediately — never waste money retrying a bad request.
- Backoff: `min(baseDelayMs * 2^attempt, maxDelayMs)` with optional ±20% jitter (defaults to `maxRetries=3`, `baseDelayMs=1000`, `maxDelayMs=30000`, `jitter=true`).
- Wired into `run.ts`: the `runPipelineV2` call is wrapped in `withRetry(...)`. Each retry emits a `::notice::` line to `$GITHUB_STEP_SUMMARY` (`↻ retry N/3 after Xms (ErrorName: message)`) before the next attempt fires.

#### Pipeline source cache (per-job temp)
- New `src/source-cache.ts` exporting `getCachedPipelineSource(file, fetchFn)` that memoizes `pipeline.yaml` reads on disk for the lifetime of a single GH Actions job.
- Cache location: `$RUNNER_TEMP/pipeline-action-cache/` — wiped automatically between jobs by GH Actions, no manual cleanup.
- Cache key: SHA-256 of the absolute file path. Cache value: JSON record `{ content, mtimeMs, size }` written atomically via a unique `.tmp` rename so concurrent readers never see a partial file.
- Invalidation: every read re-stats the source file; mtime or size mismatch forces a re-fetch (defense against clock skew on some filesystems).
- Wired into `run.ts`: when `params.resolved_from === 'file'`, we warm the cache and log `↻ pipeline source cache hit: …` or `↓ pipeline source cache populated: … (N bytes)` to the step summary. Matrix builds and multi-step workflows within the same job skip the disk read.

#### Pre-step `agentsmarket validate`
- New `runs.pre` step in `action.yml` that runs `npx @agentsmarket/cli@^0.9.0 validate <pipeline_file>` BEFORE the main `node20` step.
- Behaviour:
  - `pipeline_file` valid → `validation_status=passed`, main runs.
  - `pipeline_file` invalid → `validation_status=failed`, pre-step exits 1, GH Actions fails the action before main is invoked. No LLM dollars wasted on a malformed spec.
  - `pipeline_yaml` (inline) provided → `validation_status=skipped`; the main step's `loadPipelineYaml` still validates the spec.
- The pre-step's fail-fast exit code is the gate (node actions don't expose `if:` on `runs.main`, but a non-zero exit from a `pre` step short-circuits before main).
- Requires `@agentsmarket/cli` to be installable from npm (it is — v0.9.0+ is published).

### Added — Output layer (Agent C)

#### Structured JSON findings output
- New `src/output-formatter.ts` module — `formatFindings(rawOutput)` parses `Record<stage_id, string>` into a flat `ReviewFinding[]`.
- Normalizes wedge field aliases (`path`/`file`, `description`/`message`, `cwe_id`/`cwe`, `fix_suggestion`/`recommendation`) into the canonical `ReviewFinding` shape: `{ severity, file, line?, message, cwe?, confidence, recommendation? }`.
- Merges findings across stages and dedupes by `(file, line, cwe)` — keeps the highest-confidence occurrence.
- New action outputs `findings_json` (full array) + `findings_count_json` (`{ critical, high, medium, low }`).
- Regex fallback for plain-text stage outputs (best-effort, documented as lossy). Confidence fixed at `0.5` so the structured version wins on dedupe when both exist.

#### Severity filter
- `filterBySeverity(findings, threshold)` exported from `output-formatter.ts`. Threshold = `critical | high | medium | low | all`. Unknown values fall back to `'low'` (backward compat — same as v0.2.x which listed every finding).
- New action input `severity_threshold` (env var `INPUT_SEVERITY_THRESHOLD`, default `'low'`). Read directly via `process.env` in `output-formatter.ts` — bypasses `src/inputs.ts` to keep the module self-contained.
- New action output `summary_only_findings_json` — `JSON.stringify` of the filtered set.
- Step-summary section `### Findings above threshold` lists the filtered findings with severity, file:line, optional CWE, and confidence.

#### GitHub status check pass/fail
- New `src/status-check.ts` module — `computeStatus(findings, failOn)` returns `{ status: 'passed' | 'failed', failed_count, max_severity }`. Default `failOn` = `'critical'` (any critical finding = fail). Unknown values fall back to `'critical'` (safe default — never silently greenwashes).
- New action input `fail_on` (env var `INPUT_FAIL_ON`, default `'critical'`). Same self-contained env-var-read pattern as `severity_threshold`.
- New action outputs `status` (passed/failed), `failed_count` (integer), `max_severity` (highest severity or empty).
- Step-summary adds a `| Status |` row with ✅/❌ badge + failing count + max severity.
- **Pipeline-action itself does NOT call the GitHub API.** Consumer workflows read these outputs and post the status check via `gh api` or `actions/github-script` — see `README.md` "PR-review consumer contract" + `github-workflows/workflows/ai-code-review.yml` for the canonical pattern.

### Tests (152 passing, 1 skipped)
- `tests/inputs.test.ts` — 8 new tests for `normalizeContextMode`.
- `tests/retry.test.ts` (NEW) — 23 tests for `withRetry`, `computeBackoffMs`, `defaultRetryable`.
- `tests/source-cache.test.ts` (NEW) — 10 tests for miss→hit lifecycle, mtime/size invalidation, concurrent reads, atomic write.
- `tests/output-formatter.test.ts` (NEW) — 56 tests covering structured findings, severity filter, status check, helpers.
- Extended `tests/streaming.test.ts` — 8 new tests for `writeActionSummary` additive rendering.
- Existing test helpers in `tests/{run,provider,provider-integration,pipeline-source}.test.ts` updated to include the new required `context_mode` field — no expectation changes.

### Compatibility
- **Additive only.** All v0.2.1 inputs (`api_key`, `provider`, `pipeline_file`, `pipeline_yaml`, `model`, `inputs_json`, `fail_fast`, `mock`) keep their defaults and semantics.
- All v0.2.1 outputs (`result_json`, `total_ms`, `total_cost_usdc`, `stage_count`, per-stage outputs) keep their shape and values.
- `context_mode` defaults to `imports` (additive — v0.2.1 had no such input).
- `severity_threshold` defaults to `'low'` (equivalent to v0.2.x behaviour of listing every finding).
- `fail_on` defaults to `'critical'` (safe default — never silently greenwashes).
- New inputs are optional with safe defaults. Unknown values fall back to defaults, never throw.
- Retry is a transparent wrapper (no behaviour change for pipelines that never hit 429/5xx).
- Source cache is transparent memoization (no behaviour change; just N-1 fewer disk reads in matrix builds).
- Pre-step is only active when `pipeline_file` is provided; inline `pipeline_yaml` consumers see zero change.
- Existing step-summary format is preserved when callers omit the new `findingsCount` / `filteredFindings` / `status` fields.

## v0.2.1 (2026-09-26) — YAML hotfix

### Fixed
- **Critical:** v0.2.0 `action.yml` line 2 had an unquoted YAML flow mapping
  `(provider: minimax|openai|anthropic|openrouter)`. GitHub Actions rejected
  every consumer at Set-up-job with
  `Mapping values are not allowed here. Line 2, Col 71`. v0.2.0 was
  completely unloadable. One-line quote wrap restores the action.yml
  parser-validity for any consumer pinning `@v0.2.1`.

## v0.2.0 (2026-09-26)

### Added
- `provider` input (`minimax|openai|anthropic|openrouter`, default `minimax`).
- Per-provider API key resolution: `api_key` input, else `MINIMAX_API_KEY` /
  `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `OPENROUTER_API_KEY` by provider.
- Native `openai` (`OpenAIChatProvider`) and `anthropic` (`AnthropicProvider`)
  backends (runtime adapters); `openrouter` gateway unchanged.
- Rich `$GITHUB_STEP_SUMMARY` report: pipeline name, provider, model, total
  cost, wall-clock duration, stage count + per-stage sections.
- `AGENTSMARKET_PROVIDER` plumbed into pipeline env expansion.

### Changed
- Provider is explicit — model-name sniffing removed. A model that does not
  belong to the selected provider fails fast naming supported models + hint.
- All errors include `[provider=… model=…]` context; missing-key errors name
  the expected env var and list which provider keys are set.
- `action.yml` description mentions the provider choice.

### Compatibility
- Additive only: all v0.1.0 inputs keep working; default run
  (`provider: minimax`, `model: MiniMax-M3`) is unchanged.

## v0.1.0 (R12.1 scaffold)

- Initial action: run `pipeline.yaml` in a step, stream stages as GH log
  groups, set `result_json` / `total_ms` / `total_cost_usdc` / `stage_count` /
  per-stage outputs. MiniMax by default, OpenRouter via model-name sniffing,
  `mock` mode for dry-runs. `uses:` skill stages report "skill not found".
