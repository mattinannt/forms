output "server_ipv4" {
  value = hcloud_server.forms.ipv4_address
}

output "server_ipv6" {
  value = hcloud_server.forms.ipv6_address
}

output "admin_user" {
  value = var.admin_user
}

output "tunnel_id" {
  value = cloudflare_zero_trust_tunnel_cloudflared.forms.id
}

output "tunnel_token" {
  value     = data.cloudflare_zero_trust_tunnel_cloudflared_token.forms.token
  sensitive = true
}

output "hostname" {
  value = var.hostname
}

output "cloudflare_zone_id" {
  value = var.cloudflare_zone_id
}
