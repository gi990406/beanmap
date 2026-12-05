#!/bin/sh
set -eu

private_key=/mysql-private-key/private_key.pem
public_key=/mysql-public-key/public_key.pem

if [ ! -s "$private_key" ] || [ ! -s "$public_key" ]; then
  rm -f "$private_key" "$public_key"
  openssl genrsa -out "$private_key" 2048
  openssl rsa -in "$private_key" -pubout -out "$public_key"
fi

chown mysql:mysql /mysql-private-key "$private_key" /mysql-public-key "$public_key"
chmod 700 /mysql-private-key
chmod 600 "$private_key"
chmod 755 /mysql-public-key
chmod 644 "$public_key"
