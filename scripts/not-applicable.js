const suite = process.argv[2] ?? "requested";
console.log(
  `No ${suite} suite applies in M00: simulation behavior is out of scope until its owning milestone.`,
);
