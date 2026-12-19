/**
 * scripts/run-migrations.ts `main` (#2388).
 *
 * Documented behavior: runs all pending TypeORM migrations against the
 * configured database, or reverts the last one with `--revert`. The data
 * source is mocked so no Postgres is needed; the script runs `main()` on
 * import, so each case loads it in an isolated module registry.
 */

const mockDataSource = {
  initialize: jest.fn(),
  runMigrations: jest.fn(),
  undoLastMigration: jest.fn(),
  destroy: jest.fn(),
};

jest.mock('../src/migration.datasource', () => ({ migrationDataSource: mockDataSource }), {
  virtual: true,
});

const flush = () => new Promise((resolve) => setImmediate(resolve));

async function runScript(args: string[] = []): Promise<void> {
  const savedArgv = process.argv;
  process.argv = ['node', 'scripts/run-migrations.ts', ...args];
  try {
    jest.isolateModules(() => {
      require('./run-migrations');
    });
    await flush();
    await flush();
  } finally {
    process.argv = savedArgv;
  }
}

describe('run-migrations main', () => {
  let exitSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockDataSource.initialize.mockResolvedValue(mockDataSource);
    mockDataSource.runMigrations.mockResolvedValue([]);
    mockDataSource.undoLastMigration.mockResolvedValue(undefined);
    mockDataSource.destroy.mockResolvedValue(undefined);
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    exitSpy = jest
      .spyOn(process, 'exit')
      .mockImplementation((() => undefined) as unknown as typeof process.exit);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('runs all pending migrations, each in its own transaction, then disconnects', async () => {
    mockDataSource.runMigrations.mockResolvedValue([{ name: 'Init1700000000000' }]);

    await runScript();

    expect(mockDataSource.initialize).toHaveBeenCalledTimes(1);
    expect(mockDataSource.runMigrations).toHaveBeenCalledWith({ transaction: 'each' });
    expect(mockDataSource.undoLastMigration).not.toHaveBeenCalled();
    expect(mockDataSource.destroy).toHaveBeenCalledTimes(1);
    expect(console.log).toHaveBeenCalledWith('[migrations] ran: Init1700000000000');
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('reports when there are no pending migrations', async () => {
    await runScript();

    expect(console.log).toHaveBeenCalledWith('[migrations] no pending migrations');
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('reverts only the last migration with --revert', async () => {
    await runScript(['--revert']);

    expect(mockDataSource.undoLastMigration).toHaveBeenCalledTimes(1);
    expect(mockDataSource.runMigrations).not.toHaveBeenCalled();
    expect(mockDataSource.destroy).toHaveBeenCalledTimes(1);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('still disconnects and exits 1 when a migration fails', async () => {
    const failure = new Error('relation already exists');
    mockDataSource.runMigrations.mockRejectedValue(failure);

    await runScript();

    expect(mockDataSource.destroy).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith('[migrations] FAILED:', failure);
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('exits 1 without migrating when the database connection fails', async () => {
    mockDataSource.initialize.mockRejectedValue(new Error('ECONNREFUSED'));

    await runScript();

    expect(mockDataSource.runMigrations).not.toHaveBeenCalled();
    expect(mockDataSource.undoLastMigration).not.toHaveBeenCalled();
    expect(exitSpy).toHaveBeenCalledWith(1);
  });
});
