/**
 * The version this bundle was built from.
 *
 * It used to be a hand-written constant, and it lied: the bundle of every tag
 * from v0.4.3 to v0.4.5 printed "pipeline-action v0.4.2" while the tag and
 * package.json said 0.4.3, 0.4.4 and 0.4.5. The log is the only place a
 * consumer can see which release actually ran, so a wrong version there sends
 * the audit to a release that never existed — and the drift was invisible,
 * because the comment in the code and the tag agreed with each other.
 *
 * Reading package.json makes the drift impossible: the version is baked in
 * at build time from the same file the release is cut from. It lives in its
 * own module because two different surfaces print it — the run log and the
 * review comment the action posts on the PR — and a constant that lives in
 * one of them is a constant the other one will forget.
 */
import pkg from '../package.json';

export const ACTION_VERSION: string = pkg.version;
