/** poly-decomp ships no types; Matter only needs the module object handed to `Common.setDecomp`. */
declare module "poly-decomp";

/**
 * `Resolver._restingThresh` is a real, documented-in-source tuning constant that
 * matter-js's types leave out because of the underscore. `game.ts` lowers it so
 * that grazing banks keep their restitution; see the comment there.
 */
declare namespace Matter {
  export namespace Resolver {
    let _restingThresh: number;
  }
}
