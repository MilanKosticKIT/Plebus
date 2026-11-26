# Runtime image only. Build the client on the host first (npm run build),
# so no registry credentials are needed inside the image build. In GitLab CI the
# node job builds client/dist and node_modules/ws and hands them to the build job.
# The node user is UID 1000, as on the NUC (/srv/plebus/data).
FROM node:24.22.3-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 DATA_DIR=/data CLIENT_DIR=/app/client/dist
COPY package.json ./
COPY node_modules/ws node_modules/ws
COPY shared/src shared/src
COPY server/src server/src
COPY client/dist client/dist
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=4 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8080/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "--disable-warning=ExperimentalWarning", "server/src/main.ts"]
