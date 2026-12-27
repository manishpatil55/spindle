# Loads reader.dylib and runs it. See reader.m for why this goes through perl.
use DynaLoader;
my $library = DynaLoader::dl_load_file($ARGV[0], 0) or die DynaLoader::dl_error();
my $symbol = DynaLoader::dl_find_symbol($library, "run_reader") or die "run_reader is missing\n";
my $run = DynaLoader::dl_install_xsub("main::run_reader", $symbol);
&$run();
