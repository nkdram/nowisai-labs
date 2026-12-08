FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update -qq && apt-get install -y -qq bubblewrap curl python3 ca-certificates git make g++ bison flex pkg-config \
      libprotobuf-dev protobuf-compiler libnl-route-3-dev libtool autoconf >/dev/null \
 && git clone -q --depth 1 --branch 3.4 https://github.com/google/nsjail /tmp/nsjail \
 && make -C /tmp/nsjail -j8 >/dev/null 2>&1 && install /tmp/nsjail/nsjail /usr/local/bin/nsjail && rm -rf /tmp/nsjail
