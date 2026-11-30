{
  description = "Joseph Broder personal site";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.11";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" ];
      each = fn:
        nixpkgs.lib.genAttrs systems (system:
          fn nixpkgs.legacyPackages.${system});
    in
    {
      packages = each (pkgs:
        let
          fs = pkgs.lib.fileset;
        in
        {
          default = pkgs.buildNpmPackage {
            pname = "personal-website";
            version = "4.0.0";
            src = fs.toSource {
              root = ./.;
              fileset = fs.unions [
                ./package.json
                ./package-lock.json
                ./eleventy.config.js
                ./scripts/plain-css.mjs
                ./src
              ];
            };
            npmDepsHash = "sha256-abP9xkOlU6VONBclMfOUpkdsydXCx7Rih8u2jxTPmDI=";
            nodejs = pkgs.nodejs_24;
            env.NODE_ENV = "development";
            installPhase = ''
              mkdir -p "$out"
              cp -r _site/. "$out/"
            '';
          };
        });

      apps = each (pkgs: {
        default = {
          type = "app";
          program = pkgs.lib.getExe (pkgs.writeShellApplication {
            name = "dev";
            runtimeInputs = [ pkgs.nodejs_24 ];
            text = ''
              if [ ! -d node_modules ]; then
                npm ci
              fi
              npm run dev
            '';
          });
        };
      });

      devShells = each (pkgs: {
        default = pkgs.mkShell {
          packages = [ pkgs.nodejs_24 ];
        };
      });
    };
}
