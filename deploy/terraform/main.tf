locals {
  labels = { app = "forms", environment = "production" }
}

resource "hcloud_ssh_key" "admin" {
  name       = "${var.name}-admin"
  public_key = var.admin_ssh_public_key
  labels     = local.labels
}

# Only SSH from the operator and ICMP are allowed in. The application is
# reached exclusively through the outbound Cloudflare Tunnel.
resource "hcloud_firewall" "server" {
  name   = var.name
  labels = local.labels

  rule {
    description = "SSH from operators"
    direction   = "in"
    protocol    = "tcp"
    port        = "22"
    source_ips  = var.admin_cidrs
  }

  rule {
    description = "ICMP"
    direction   = "in"
    protocol    = "icmp"
    source_ips  = ["0.0.0.0/0", "::/0"]
  }
}

resource "hcloud_server" "forms" {
  name               = var.name
  server_type        = var.server_type
  location           = var.location
  image              = var.image
  ssh_keys           = [hcloud_ssh_key.admin.id]
  firewall_ids       = [hcloud_firewall.server.id]
  labels             = local.labels
  delete_protection  = true
  rebuild_protection = true
  backups            = false

  public_net {
    ipv4_enabled = true
    ipv6_enabled = true
  }

  user_data = templatefile("${path.module}/cloud-init.yaml.tftpl", {
    admin_user = var.admin_user
    public_key = var.admin_ssh_public_key
  })

  lifecycle {
    ignore_changes = [user_data, image, ssh_keys]
  }
}

resource "cloudflare_zero_trust_tunnel_cloudflared" "forms" {
  account_id = var.cloudflare_account_id
  name       = var.name
  config_src = "cloudflare"
}

resource "cloudflare_zero_trust_tunnel_cloudflared_config" "forms" {
  account_id = var.cloudflare_account_id
  tunnel_id  = cloudflare_zero_trust_tunnel_cloudflared.forms.id

  config = {
    ingress = [
      {
        hostname = var.hostname
        service  = "http://127.0.0.1:3000"
        origin_request = {
          connect_timeout = 10
        }
      },
      {
        service = "http_status:404"
      },
    ]
  }
}

resource "cloudflare_dns_record" "forms" {
  zone_id = var.cloudflare_zone_id
  name    = var.hostname
  type    = "CNAME"
  content = "${cloudflare_zero_trust_tunnel_cloudflared.forms.id}.cfargotunnel.com"
  proxied = true
  ttl     = 1
  comment = "Forms production tunnel (managed by Terraform)"
}

data "cloudflare_zero_trust_tunnel_cloudflared_token" "forms" {
  account_id = var.cloudflare_account_id
  tunnel_id  = cloudflare_zero_trust_tunnel_cloudflared.forms.id
}
