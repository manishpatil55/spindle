class Spindle < Formula
  desc "Widgets that show what you're playing, from any player"
  homepage "https://github.com/manishpatil55/spindle"
  url "@url@"
  sha256 "@sha256@"
  license "Unlicense"

  depends_on "node"

  def install
    system "npm", "install", *std_npm_args
    app = libexec/"lib/node_modules/spindle/app"
    # The desktop widget and the part that reads the current song are compiled here, on the Mac they run on.
    system "/bin/sh", app/"mac/build.sh", app/"mac/build" if OS.mac?
    bin.install_symlink libexec/"bin/spindle"
  end

  service do
    run [opt_bin/"spindle", "run"]
    keep_alive crashed: true
    environment_variables PATH: std_service_path_env
  end

  def caveats
    <<~TEXT
      Start it with: spindle
      To start it whenever you log in: brew services start spindle
    TEXT
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/spindle version")
    assert_match "not running", shell_output("SPINDLE_PORT=#{free_port} #{bin}/spindle now 2>&1", 1)
  end
end
