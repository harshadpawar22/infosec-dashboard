// SQL Server connection pool (only initialised when a DB is configured).
const config = require("./config");

let _sql = null;
function getSql() {
  if (!_sql) _sql = require("mssql");
  return _sql;
}

let poolPromise = null;

function getPool() {
  if (!config.useDb) return null;
  if (!poolPromise) {
    const sql = getSql();
    poolPromise = new sql.ConnectionPool({
      server: config.db.server,
      port: config.db.port,
      database: config.db.database,
      user: config.db.user,
      password: config.db.password,
      options: config.db.options,
      pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
    })
      .connect()
      .then((pool) => {
        console.log("Connected to SQL Server:", config.db.server);
        return pool;
      });
  }
  return poolPromise;
}

module.exports = { getSql, getPool };
