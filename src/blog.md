---
title: Blog — Joseph Broder
layout: base.html
permalink: /blog/
---
<header class="mb-10">
  <a class="text-xl font-semibold text-neutral-100 hover:underline" href="/">Joseph Broder</a>
</header>
<h1 class="mb-8 text-4xl font-bold text-neutral-100">Blog</h1>
{% if collections.post and collections.post | length %}
<ul class="space-y-4">
  {% for post in collections.post | reverse %}
  <li>
    <a class="text-lg text-neutral-100 hover:underline" href="{{ post.url }}">{{ post.data.title }} <span class="text-neutral-400">{{ post.date | postDate }}</span></a>
  </li>
  {% endfor %}
</ul>
{% else %}
<p class="text-lg">No articles yet.</p>
{% endif %}
