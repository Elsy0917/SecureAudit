<?php
declare(strict_types=1);

function connect(): PDO
{
    $host = getenv('SECUREAUDIT_DB_HOST') ?: '127.0.0.1';
    $port = getenv('SECUREAUDIT_DB_PORT') ?: '3306';
    $name = getenv('SECUREAUDIT_DB_NAME') ?: 'secureaudit';
    $user = getenv('SECUREAUDIT_DB_USER') ?: 'root';
    $password = getenv('SECUREAUDIT_DB_PASSWORD');
    $db = new PDO("mysql:host=$host;port=$port;dbname=$name;charset=utf8mb4", $user, $password === false ? '' : $password, [
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $db->exec("SET time_zone = '-04:00'");
    return $db;
}

function query(PDO $db, string $sql, array $params = []): PDOStatement
{
    $statement = $db->prepare($sql);
    $statement->execute($params);
    return $statement;
}
